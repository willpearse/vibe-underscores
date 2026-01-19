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
        await vscode.commands.executeCommand('vibe-underscores.smartUnderscore');
        moveCursorToEnd();
        assert.strictEqual(doc.getText(), ' <- ');

        // 2. Second press
        await vscode.commands.executeCommand('vibe-underscores.smartUnderscore');
        moveCursorToEnd();
        assert.strictEqual(doc.getText(), ' -> ');

        // 3. Third press
        await vscode.commands.executeCommand('vibe-underscores.smartUnderscore');
        moveCursorToEnd();
        assert.strictEqual(doc.getText(), '_');

        // 4. Fourth press (cycle back)
        await vscode.commands.executeCommand('vibe-underscores.smartUnderscore');
        moveCursorToEnd();
        assert.strictEqual(doc.getText(), ' <- ');
    });

    test('Inside String Detection', async () => {
        const doc = await vscode.workspace.openTextDocument({ language: 'r', content: '"text' });
        const editor = await vscode.window.showTextDocument(doc);

        // Move cursor to end of "text
        const pos = new vscode.Position(0, 5);
        editor.selection = new vscode.Selection(pos, pos);

        await vscode.commands.executeCommand('vibe-underscores.smartUnderscore');
        assert.strictEqual(doc.getText(), '"text_');
    });

    test('After Multi-line String', async () => {
        const doc = await vscode.workspace.openTextDocument({ language: 'r', content: '"line1\nline2"\n' });
        const editor = await vscode.window.showTextDocument(doc);

        // Move cursor to end of document
        const pos = new vscode.Position(2, 0);
        editor.selection = new vscode.Selection(pos, pos);

        await vscode.commands.executeCommand('vibe-underscores.smartUnderscore');
        assert.strictEqual(doc.getText(), '"line1\nline2"\n <- ');
    });

    test('Rmd Support (In/Out of Chunk)', async () => {
        const content = 'Text before\n```{r}\n\n```\nText after';
        const doc = await vscode.workspace.openTextDocument({ language: 'rmd', content });
        const editor = await vscode.window.showTextDocument(doc);

        // 1. Outside chunk (before)
        let pos = new vscode.Position(0, 0);
        editor.selection = new vscode.Selection(pos, pos);
        await vscode.commands.executeCommand('vibe-underscores.smartUnderscore');
        assert.strictEqual(doc.getText(), '_Text before\n```{r}\n\n```\nText after');

        // 2. Inside chunk
        pos = new vscode.Position(2, 0); // Inside the empty line of the chunk
        editor.selection = new vscode.Selection(pos, pos);
        await vscode.commands.executeCommand('vibe-underscores.smartUnderscore');
        assert.strictEqual(doc.getText(), '_Text before\n```{r}\n <- \n```\nText after');

        // 3. Outside chunk (after)
        const lastLine = doc.lineAt(4);
        pos = lastLine.range.end;
        editor.selection = new vscode.Selection(pos, pos);
        await vscode.commands.executeCommand('vibe-underscores.smartUnderscore');
        assert.strictEqual(doc.getText(), '_Text before\n```{r}\n <- \n```\nText after_');
    });
});
