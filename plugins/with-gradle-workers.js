// Limits how many Gradle tasks run at once in the generated android/ project.
//
// The free EAS builders (4 vCPU, 16 GB) ran out of memory when Gradle compiled the C++ of
// Skia, Reanimated, Worklets, Screens and expo-modules-core all at the same time: the
// compiler was killed. Two workers keep the CPUs busy (each CMake build already runs several
// compile jobs) without exhausting the memory.
const { withGradleProperties } = require('expo/config-plugins');

const KEY = 'org.gradle.workers.max';
const DEFAULT_MAX_WORKERS = 2;

function withGradleWorkers(config, { maxWorkers = DEFAULT_MAX_WORKERS } = {}) {
  if (!Number.isInteger(maxWorkers) || maxWorkers < 1) {
    throw new Error(`with-gradle-workers: maxWorkers must be a positive integer (got ${maxWorkers}).`);
  }
  return withGradleProperties(config, (gradleConfig) => {
    const others = gradleConfig.modResults.filter(
      (item) => !(item.type === 'property' && item.key === KEY)
    );
    gradleConfig.modResults = [...others, { type: 'property', key: KEY, value: String(maxWorkers) }];
    return gradleConfig;
  });
}

module.exports = withGradleWorkers;
