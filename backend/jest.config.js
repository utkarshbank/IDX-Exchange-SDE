module.exports = {
  testEnvironment: "node",
  collectCoverage: true,
  collectCoverageFrom: ["routes/**/*.js"],
  coverageReporters: ["text"],
  coverageThreshold: { global: { statements: 70, lines: 70 } },
};