const mysql = require('mysql2/promise');

const config = {
  host: process.env.DB_HOST || '124.223.5.159',
  port: parseInt(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'cnki',
  password: process.env.DB_PASSWORD || 'cnki123456',
  database: process.env.DB_NAME || 'cnki_spider_db',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  charset: 'utf8mb4'
};

console.log(`[Database] Connecting to ${config.host}:${config.port}/${config.database}`);

const pool = mysql.createPool(config);

module.exports = pool;