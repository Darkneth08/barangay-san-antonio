const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

const CONFIG_DIR = path.join(__dirname, '..', 'config');
const cache = new Map();

const clone = (value) => JSON.parse(JSON.stringify(value));

const resolveConfigPath = (fileName) => path.join(CONFIG_DIR, fileName);

const loadFromDisk = (fileName, parser, fallbackValue) => {
  const cacheKey = fileName;
  const stats = fs.existsSync(resolveConfigPath(fileName))
    ? fs.statSync(resolveConfigPath(fileName))
    : null;
  const stamp = stats ? String(stats.mtimeMs) : 'missing';
  const cached = cache.get(cacheKey);

  if (cached && cached.stamp === stamp) {
    return clone(cached.value);
  }

  try {
    const raw = fs.readFileSync(resolveConfigPath(fileName), 'utf8');
    const parsed = parser(raw);
    const value = parsed && typeof parsed === 'object' ? parsed : clone(fallbackValue);
    cache.set(cacheKey, { stamp, value: clone(value) });
    return clone(value);
  } catch (error) {
    cache.set(cacheKey, { stamp, value: clone(fallbackValue) });
    return clone(fallbackValue);
  }
};

const loadJsonConfig = (fileName, fallbackValue = {}) => (
  loadFromDisk(fileName, (raw) => JSON.parse(raw), fallbackValue)
);

const loadYamlConfig = (fileName, fallbackValue = {}) => (
  loadFromDisk(fileName, (raw) => yaml.load(raw), fallbackValue)
);

module.exports = {
  loadJsonConfig,
  loadYamlConfig,
  resolveConfigPath
};
