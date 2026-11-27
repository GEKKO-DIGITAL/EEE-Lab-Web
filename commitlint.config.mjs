export default {
  extends: ["@commitlint/config-conventional"],
  rules: {
    "scope-enum": [
      1,
      "always",
      [
        "web",
        "functions",
        "schemas",
        "rbac",
        "search",
        "config",
        "firebase",
        "ci",
        "deps",
        "docs",
        "release",
      ],
    ],
    "subject-case": [0],
  },
};
