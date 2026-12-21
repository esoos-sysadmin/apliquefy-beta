module.exports = {
  extends: ['@commitlint/config-conventional'],
  // O histórico do repo usa cabeçalhos/linhas longas e siglas ("PWA") no assunto.
  rules: {
    'header-max-length': [0],
    'body-max-line-length': [0],
    'footer-max-line-length': [0],
    'subject-case': [0],
  },
};
