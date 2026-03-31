// Mock sharp module for text-only embeddings
// This avoids the sharp native dependency error when only using text features

module.exports = function sharp() {
    throw new Error('Image processing (sharp) is not available in this configuration. Use text-only features.');
};

module.exports.default = module.exports;
