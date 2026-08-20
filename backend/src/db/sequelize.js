/**
 * Sequelize instance for AdminJS
 * SQLite database configuration
 */

import { Sequelize } from 'sequelize'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// Keep AdminJS on the same database as the main SQL layer. In production
// DATA_DIR is /var/lib/deep-agg/var; local development keeps the repository
// default under var/.
export function resolveSequelizeDbPath(dataDir = process.env.DATA_DIR) {
  return path.join(dataDir || path.join(__dirname, '../../var'), 'db', 'deepagg.sqlite')
}

const dbPath = resolveSequelizeDbPath()

// Sequelize instance
const sequelize = new Sequelize({
  dialect: 'sqlite',
  storage: dbPath,
  logging: process.env.NODE_ENV === 'development' ? console.log : false,
  define: {
    timestamps: true,
    underscored: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at'
  }
})

export default sequelize
