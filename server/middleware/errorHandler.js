const errorHandler = (err, req, res, next) => {
  const status = Number(err && err.status) || 500;
  const isProd = process.env.NODE_ENV === 'production';
  console.error('[Travelora Server Error]:', status, (err && err.name) || 'Error', isProd && status >= 500 ? '' : (err && err.message) || '');
  res.status(status).json({
    success: false,
    message: status >= 500 && isProd ? 'Internal Server Error' : ((err && err.message) || 'Internal Server Error'),
  });
};

module.exports = errorHandler;
