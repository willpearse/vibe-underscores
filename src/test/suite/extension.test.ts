import * as assert from 'assert';
import * as vscode from 'vscode';
import { handleTerminalSmartUnderscore, resetTerminalState } from '../../extension';

suite('Extension Test Suite', () => {
    vscode.window.showInformationMessage('Start all tests.');

    test('Smart Underscore Cycling', async () => {
        const doc = await vscode.workspace.openTextDocument({ language: 'r', content: '' });
        const editor = await vscode.window.showTextDocument(doc);

        // Helper to move cursor to end of doc
        const moveCursorToEnd = () => {
            const pos = doc.lineAt(doc.lineCount - 1).range.end;
            editor.selection = new vscode.Selection(pos, pos);
        };

        // 1. First press
        await vscode.commands.executeCommand('joi-vscode.smartUnderscore');
        moveCursorToEnd();
        assert.strictEqual(doc.getText(), ' <- ');

        // 2. Second press
        await vscode.commands.executeCommand('joi-vscode.smartUnderscore');
        moveCursorToEnd();
        assert.strictEqual(doc.getText(), '_');

        // 3. Third press (cycle back)
        await vscode.commands.executeCommand('joi-vscode.smartUnderscore');
        moveCursorToEnd();
        assert.strictEqual(doc.getText(), ' <- ');
    });

    test('Inside String Detection', async () => {
        const doc = await vscode.workspace.openTextDocument({ language: 'r', content: '"text' });
        const editor = await vscode.window.showTextDocument(doc);

        // Move cursor to end of "text
        const pos = new vscode.Position(0, 5);
        editor.selection = new vscode.Selection(pos, pos);

        await vscode.commands.executeCommand('joi-vscode.smartUnderscore');
        assert.strictEqual(doc.getText(), '"text_');
    });

    test('After Multi-line String', async () => {
        const doc = await vscode.workspace.openTextDocument({ language: 'r', content: '"line1\nline2"\n' });
        const editor = await vscode.window.showTextDocument(doc);

        // Move cursor to end of document
        const pos = new vscode.Position(2, 0);
        editor.selection = new vscode.Selection(pos, pos);

        await vscode.commands.executeCommand('joi-vscode.smartUnderscore');
        assert.strictEqual(doc.getText(), '"line1\nline2"\n <- ');
    });

    test('Rmd Support (In/Out of Chunk)', async () => {
        const content = 'Text before\n```{r}\n\n```\nText after';
        const doc = await vscode.workspace.openTextDocument({ language: 'rmd', content });
        const editor = await vscode.window.showTextDocument(doc);

        // 1. Outside chunk (before)
        let pos = new vscode.Position(0, 0);
        editor.selection = new vscode.Selection(pos, pos);
        await vscode.commands.executeCommand('joi-vscode.smartUnderscore');
        assert.strictEqual(doc.getText(), '_Text before\n```{r}\n\n```\nText after');

        // 2. Inside chunk
        pos = new vscode.Position(2, 0); // Inside the empty line of the chunk
        editor.selection = new vscode.Selection(pos, pos);
        await vscode.commands.executeCommand('joi-vscode.smartUnderscore');
        assert.strictEqual(doc.getText(), '_Text before\n```{r}\n <- \n```\nText after');

        // 3. Outside chunk (after)
        const lastLine = doc.lineAt(4);
        pos = lastLine.range.end;
        editor.selection = new vscode.Selection(pos, pos);
        await vscode.commands.executeCommand('joi-vscode.smartUnderscore');
        assert.strictEqual(doc.getText(), '_Text before\n```{r}\n <- \n```\nText after_');
    });

    test('Smart Underscore Toggle', async () => {
        const config = vscode.workspace.getConfiguration('joi-vscode');
        await config.update('smartUnderscore.enabled', false, vscode.ConfigurationTarget.Global);

        try {
            const doc = await vscode.workspace.openTextDocument({ language: 'r', content: '' });
            await vscode.window.showTextDocument(doc);

            await vscode.commands.executeCommand('joi-vscode.smartUnderscore');
            // If disabled, it should just be an underscore (type command is called)
            assert.strictEqual(doc.getText(), '_');
        } finally {
            await config.update('smartUnderscore.enabled', true, vscode.ConfigurationTarget.Global);
        }
    });

    test('Paragraph Navigation', async () => {
        const content = 'Para 1\n\nPara 2\n\nPara 3';
        const doc = await vscode.workspace.openTextDocument({ language: 'plaintext', content });
        const editor = await vscode.window.showTextDocument(doc);

        editor.selection = new vscode.Selection(0, 0, 0, 0);

        // Move down to next paragraph (should land on line 2: "Para 2" or line 1 which is blank)
        // VS Code's nextBlankLine typically moves to the next blank line or the end.
        // Let's test the specific behaviour.
        await vscode.commands.executeCommand('cursorMove', { to: 'nextBlankLine', by: 'line' });
        // In "Para 1\n\nPara 2", line 0 is "Para 1", line 1 is "", line 2 is "Para 2".
        // nextBlankLine from line 0 should go to line 1.
        assert.strictEqual(editor.selection.active.line, 1, 'Should move to next blank line');

        await vscode.commands.executeCommand('cursorMove', { to: 'nextBlankLine', by: 'line' });
        // From line 1, next blank line is line 3.
        assert.strictEqual(editor.selection.active.line, 3, 'Should move to next blank line (line 3)');

        await vscode.commands.executeCommand('cursorMove', { to: 'prevBlankLine', by: 'line' });
        // From line 3, prev blank line is line 1.
        assert.strictEqual(editor.selection.active.line, 1, 'Should move back to prev blank line (line 1)');
    });

    test('Word Wrap Toggle', async function () {
        this.timeout(10000);
        const config = vscode.workspace.getConfiguration('joi-vscode');
        const editorConfig = vscode.workspace.getConfiguration('editor');

        const initialWordWrap = editorConfig.get('wordWrap');

        try {
            await config.update('wordWrap.enabled', true, vscode.ConfigurationTarget.Global);
            await new Promise(resolve => setTimeout(resolve, 1000));
            assert.strictEqual(vscode.workspace.getConfiguration('editor').get('wordWrap'), 'on');

            await config.update('wordWrap.enabled', false, vscode.ConfigurationTarget.Global);
            await new Promise(resolve => setTimeout(resolve, 1000));
            assert.strictEqual(vscode.workspace.getConfiguration('editor').get('wordWrap'), 'off');
        } finally {
            await config.update('wordWrap.enabled', true, vscode.ConfigurationTarget.Global);
            await editorConfig.update('wordWrap', initialWordWrap, vscode.ConfigurationTarget.Global);
        }
    });

    test('Paragraph Selection (Shift+Ctrl+Up/Down)', async () => {
        const content = 'Para 1\n\nPara 2\n\nPara 3';
        const doc = await vscode.workspace.openTextDocument({ language: 'plaintext', content });
        const editor = await vscode.window.showTextDocument(doc);

        editor.selection = new vscode.Selection(0, 0, 0, 0);

        // Select down
        await vscode.commands.executeCommand('cursorMove', { to: 'nextBlankLine', by: 'line', select: true });
        assert.strictEqual(editor.selection.active.line, 1);
        assert.strictEqual(editor.selection.anchor.line, 0);
        assert.strictEqual(editor.selection.isEmpty, false);

        // Select down more
        await vscode.commands.executeCommand('cursorMove', { to: 'nextBlankLine', by: 'line', select: true });
        assert.strictEqual(editor.selection.active.line, 3);
        assert.strictEqual(editor.selection.anchor.line, 0);

        // Select up (back to Para 1)
        await vscode.commands.executeCommand('cursorMove', { to: 'prevBlankLine', by: 'line', select: true });
        assert.strictEqual(editor.selection.active.line, 1);
    });

    test('Terminal Smart Underscore Cycling', async () => {
        resetTerminalState();
        const sentTexts: string[] = [];
        const mockTerminal = {
            name: 'R Interactive',
            sendText: (text: string, addNewLine?: boolean) => {
                sentTexts.push(text);
            }
        } as any as vscode.Terminal;

        // 1. First press
        handleTerminalSmartUnderscore(mockTerminal);
        assert.strictEqual(sentTexts[0], ' <- ');

        // 2. Second press
        handleTerminalSmartUnderscore(mockTerminal);
        assert.strictEqual(sentTexts[1], '\b\b\b\b_');

        // 3. Third press
        handleTerminalSmartUnderscore(mockTerminal);
        assert.strictEqual(sentTexts[2], '\b <- ');

        // 4. Fourth press (cycle back to underscore)
        handleTerminalSmartUnderscore(mockTerminal);
        assert.strictEqual(sentTexts[3], '\b\b\b\b_');
    });

    test('Terminal State Reset on Name Change', async () => {
        resetTerminalState();
        const sentTexts: string[] = [];
        const mockTerminal1 = {
            name: 'R Interactive 1',
            sendText: (text: string) => sentTexts.push(text)
        } as any as vscode.Terminal;

        const mockTerminal2 = {
            name: 'R Interactive 2',
            sendText: (text: string) => sentTexts.push(text)
        } as any as vscode.Terminal;

        // Press in terminal 1
        handleTerminalSmartUnderscore(mockTerminal1);
        assert.strictEqual(sentTexts[0], ' <- ');

        // Press in terminal 2 (should reset and start with ' <- ' again)
        handleTerminalSmartUnderscore(mockTerminal2);
        assert.strictEqual(sentTexts[1], ' <- ');
    });

    test('Recenter Cycling Logic', async () => {
        const content = 'Line 1\nLine 2\nLine 3\nLine 4\nLine 5';
        const doc = await vscode.workspace.openTextDocument({ language: 'plaintext', content });
        const editor = await vscode.window.showTextDocument(doc);

        editor.selection = new vscode.Selection(2, 0, 2, 0); // Line 3

        // We can't easily verify the actual scroll position in tests (revealRange is async and side-effect heavy)
        // but we can verify that the command executes and internal state logic doesn't crash.
        await vscode.commands.executeCommand('joi-vscode.recenter');
        await vscode.commands.executeCommand('joi-vscode.recenter');
        await vscode.commands.executeCommand('joi-vscode.recenter');

        // Change line and verify it still works (resets cycle internal to implementation)
        editor.selection = new vscode.Selection(0, 0, 0, 0);
        await vscode.commands.executeCommand('joi-vscode.recenter');

        assert.ok(true, 'Recenter command executed without error');
    });
});
