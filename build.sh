#!/bin/bash

# Exit on error
set -e

echo "Cleaning up previous builds..."
rm -f *.vsix

echo "Building extension..."
npm run package

echo "Build complete!"
ls -lh *.vsix
