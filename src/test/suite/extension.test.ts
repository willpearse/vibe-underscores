import * as assert from 'assert';
import * as vscode from 'vscode';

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
        assert.strictEqual(doc.getText(), ' -> ');

        // 3. Third press
        await vscode.commands.executeCommand('joi-vscode.smartUnderscore');
        moveCursorToEnd();
        assert.strictEqual(doc.getText(), '_');

        // 4. Fourth press (cycle back)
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

        // Just verify the command can be called without error
        await vscode.commands.executeCommand('cursorMove', { to: 'paragraphDown', by: 'line' });
        console.log(`Command 'cursorMove' to 'paragraphDown' executed. Active line: ${editor.selection.active.line}`);

        await vscode.commands.executeCommand('cursorMove', { to: 'paragraphUp', by: 'line' });
        console.log(`Command 'cursorMove' to 'paragraphUp' executed. Active line: ${editor.selection.active.line}`);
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
});
