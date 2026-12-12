require('dotenv').config();

module.exports = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 3000),
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'iibms_db',
    connectionLimit: Number(process.env.DB_POOL_LIMIT || 10),
  },
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET || 'DEV_ONLY_INSECURE_ACCESS_SECRET_CHANGE_ME',
    refreshSecret: process.env.JWT_REFRESH_SECRET || 'DEV_ONLY_INSECURE_REFRESH_SECRET_CHANGE_ME',
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  },
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS || 12),
};
