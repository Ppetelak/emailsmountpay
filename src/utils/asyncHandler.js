/**
 * Envolve um handler assincrono para que rejeicoes de Promise sejam
 * encaminhadas ao error handler do Express (que so captura erros sincronos).
 */
export function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}
