import * as vscode from 'vscode';

let lastTerminalAction: 'assignment' | 'underscore' | 'none' = 'none';
let lastTerminalName: string | undefined = undefined;

let recenterState = 0; // 0: Middle, 1: Top
let lastRecenterActiveLine = -1;

export function activate(context: vscode.ExtensionContext) {
    let disposable = vscode.commands.registerCommand('joi-vscode.smartUnderscore', async () => {
        const config = vscode.workspace.getConfiguration('joi-vscode');
        if (!config.get('smartUnderscore.enabled')) {
            await vscode.commands.executeCommand('type', { text: '_' });
            return;
        }

        const editor = vscode.window.activeTextEditor;
        const terminal = vscode.window.activeTerminal;

        // Handle Terminal
        if (!editor && terminal && isRTerminal(terminal)) {
            handleTerminalSmartUnderscore(terminal);
            return;
        }

        if (!editor) {
            return;
        }

        const document = editor.document;
        const selection = editor.selection;
        const position = selection.active;

        if (document.languageId === 'rmd' && !isInRChunk(document, position)) {
            await editor.edit(editBuilder => {
                editBuilder.insert(position, "_");
            });
            return;
        }

        if (isInsideString(document, position)) {
            await editor.edit(editBuilder => {
                editBuilder.insert(position, "_");
            });
            return;
        }

        const line = document.lineAt(position.line).text;
        const prefix = line.substring(0, position.character);

        if (position.character >= 4 && prefix.endsWith(' <- ')) {
            const range = new vscode.Range(position.translate(0, -4), position);
            await editor.edit(editBuilder => {
                editBuilder.replace(range, '_');
            });
        } else if (position.character >= 1 && prefix.endsWith('_')) {
            const range = new vscode.Range(position.translate(0, -1), position);
            await editor.edit(editBuilder => {
                editBuilder.replace(range, ' <- ');
            });
        } else {
            await editor.edit(editBuilder => {
                editBuilder.insert(position, ' <- ');
            });
        }
    });

    context.subscriptions.push(disposable);

    context.subscriptions.push(vscode.commands.registerCommand('joi-vscode.recenter', async () => {
        const editor = vscode.window.activeTextEditor;
        if (!editor) {
            return;
        }

        const position = editor.selection.active;
        const currentLine = position.line;

        // Reset cycle if we moved to a different line
        if (currentLine !== lastRecenterActiveLine) {
            recenterState = 0;
            lastRecenterActiveLine = currentLine;
        }

        const range = new vscode.Range(position, position);

        switch (recenterState) {
            case 0:
                editor.revealRange(range, vscode.TextEditorRevealType.InCenter);
                recenterState = 1;
                break;
            case 1:
                editor.revealRange(range, vscode.TextEditorRevealType.AtTop);
                recenterState = 0;
                break;
        }
    }));

    // Initial word wrap setup
    updateWordWrap();

    // Listen for configuration changes
    context.subscriptions.push(vscode.workspace.onDidChangeConfiguration(e => {
        if (e.affectsConfiguration('joi-vscode.wordWrap.enabled')) {
            updateWordWrap();
        }
    }));
}

function updateWordWrap() {
    const config = vscode.workspace.getConfiguration('joi-vscode');
    const wordWrapEnabled = config.get('wordWrap.enabled');

    // Set the global editor word wrap based on our toggle
    vscode.workspace.getConfiguration('editor').update('wordWrap', wordWrapEnabled ? 'on' : 'off', vscode.ConfigurationTarget.Global);
}

export function handleTerminalSmartUnderscore(terminal: vscode.Terminal) {
    if (lastTerminalName !== terminal.name) {
        lastTerminalAction = 'none';
        lastTerminalName = terminal.name;
    }

    if (lastTerminalAction === 'assignment') {
        // Revert ' <- ' to '_' (4 backspaces + '_')
        terminal.sendText('\b\b\b\b_', false);
        lastTerminalAction = 'underscore';
    } else if (lastTerminalAction === 'underscore') {
        // Revert '_' to ' <- ' (1 backspace + ' <- ')
        terminal.sendText('\b <- ', false);
        lastTerminalAction = 'assignment';
    } else {
        // Default: insert ' <- '
        terminal.sendText(' <- ', false);
        lastTerminalAction = 'assignment';
    }
}

export function resetTerminalState() {
    lastTerminalAction = 'none';
    lastTerminalName = undefined;
}

function isRTerminal(terminal: vscode.Terminal): boolean {
    const name = terminal.name.toLowerCase();
    return name === 'r' || name.includes('r interactive') || name.startsWith('r:');
}

function isInRChunk(document: vscode.TextDocument, position: vscode.Position): boolean {
    const text = document.getText(new vscode.Range(new vscode.Position(0, 0), position));
    const lines = text.split('\n');
    let inChunk = false;

    for (const line of lines) {
        if (line.trim().startsWith('```{r')) {
            inChunk = true;
        } else if (line.trim().startsWith('```')) {
            inChunk = false;
        }
    }

    return inChunk;
}

function isInsideString(document: vscode.TextDocument, position: vscode.Position): boolean {
    const text = document.getText(new vscode.Range(new vscode.Position(0, 0), position));
    let inDoubleQuote = false;
    let inSingleQuote = false;
    let inComment = false;

    for (let i = 0; i < text.length; i++) {
        const char = text[i];

        if (inComment) {
            if (char === '\n') {
                inComment = false;
            }
            continue;
        }

        if (char === '\\') {
            i++;
            continue;
        }

        if (inDoubleQuote) {
            if (char === '"') {
                inDoubleQuote = false;
            }
        } else if (inSingleQuote) {
            if (char === "'") {
                inSingleQuote = false;
            }
        } else {
            if (char === '"') {
                inDoubleQuote = true;
            } else if (char === "'") {
                inSingleQuote = true;
            } else if (char === '#') {
                inComment = true;
            }
        }
    }

    return inDoubleQuote || inSingleQuote;
}

export function deactivate() { }
