/**
 * AdminJS configuration - ESM version
 * Consistent with package "type": "module"
 */

import AdminJS from 'adminjs'
import AdminJSExpress from '@adminjs/express'
import AdminJSSequelize from '@adminjs/sequelize'

import session from 'express-session'

// Import models (ESM)
import {
  sequelize,
  AdminUser,
  Order,
  ApiHealth,
  ApiKey,
  StaticPage,
  ManualProduct,
  ProjectStat,
  AdminNotification,
  Setting
} from '../db/models.js'

// Register Sequelize adapter
AdminJS.registerAdapter({
  Resource: AdminJSSequelize.Resource,
  Database: AdminJSSequelize.Database
})

const isPlatformAdmin = ({ currentAdmin }) => currentAdmin?.role === 'admin'
const adminOnlyActions = {
  list: { isAccessible: isPlatformAdmin, isVisible: isPlatformAdmin },
  show: { isAccessible: isPlatformAdmin, isVisible: isPlatformAdmin },
  new: { isAccessible: isPlatformAdmin, isVisible: isPlatformAdmin },
  edit: { isAccessible: isPlatformAdmin, isVisible: isPlatformAdmin },
  delete: { isAccessible: isPlatformAdmin, isVisible: isPlatformAdmin },
  bulkDelete: { isAccessible: isPlatformAdmin, isVisible: isPlatformAdmin }
}

const adminOptions = {
  resources: [
    {
      resource: Setting,
      options: {
        navigation: { name: 'Система', icon: 'Sliders' },
        listProperties: ['key', 'category', 'type', 'updated_at', 'is_public'],
        showProperties: ['key', 'value', 'type', 'category', 'description', 'is_public', 'updated_at'],
        editProperties: ['key', 'value', 'type', 'category', 'description', 'is_public'],
        filterProperties: ['category', 'type', 'is_public'],
        sort: { sortBy: 'category', direction: 'asc' },
        properties: {
          value: { type: 'textarea', props: { rows: 3 } },
          type: {
            availableValues: [
              { value: 'string', label: 'Строка' },
              { value: 'number', label: 'Число' },
              { value: 'boolean', label: 'Логическое' },
              { value: 'json', label: 'JSON' },
              { value: 'array', label: 'Массив' }
            ]
          },
          category: {
            availableValues: [
              { value: 'general', label: 'Общие' },
              { value: 'pricing', label: 'Ценообразование' },
              { value: 'notifications', label: 'Уведомления' },
              { value: 'api', label: 'API' },
              { value: 'seo', label: 'SEO' }
            ]
          }
        },
        actions: {
          list: adminOnlyActions.list,
          show: adminOnlyActions.show,
          new: {
            ...adminOnlyActions.new,
            before: async (request) => {
              if (request.payload.key) {
                request.payload.key = request.payload.key
                  .toLowerCase()
                  .replace(/\s+/g, '_')
                  .replace(/[^a-z0-9_]/g, '')
              }
              return request
            }
          },
          edit: {
            ...adminOnlyActions.edit,
            before: async (request) => {
              if (request.payload.key) {
                request.payload.key = request.payload.key
                  .toLowerCase()
                  .replace(/\s+/g, '_')
                  .replace(/[^a-z0-9_]/g, '')
              }
              return request
            }
          },
          delete: adminOnlyActions.delete,
          bulkDelete: adminOnlyActions.bulkDelete
        }
      }
    },
    {
      resource: AdminNotification,
      options: {
        navigation: { name: 'Уведомления', icon: 'Bell' },
        listProperties: ['id', 'type', 'created_at', 'read_at'],
        showProperties: ['id', 'type', 'payload', 'created_at', 'read_at'],
        editProperties: ['type', 'payload'],
        filterProperties: ['type'],
        sort: { sortBy: 'created_at', direction: 'desc' },
        properties: {
          payload: { type: 'mixed' },
          type: {
            availableValues: [
              { value: 'order', label: 'Заказ' },
              { value: 'system', label: 'Система' },
              { value: 'alert', label: 'Оповещение' }
            ]
          }
        },
        actions: {
          markAsRead: {
            actionType: 'record',
            icon: 'CheckDouble',
            isVisible: (context) => {
              const record = context.record
              return record && !record.params.read_at
            },
            handler: async (request, response, context) => {
              const { record } = context
              if (record) {
                await record.update({ read_at: Date.now() })
                return {
                  record: record.toJSON(context.currentAdmin),
                  notice: { message: 'Отмечено как прочитанное', type: 'success' }
                }
              }
              return { record }
            }
          },
          markAsUnread: {
            actionType: 'record',
            icon: 'Undo',
            isVisible: (context) => {
              const record = context.record
              return record && record.params.read_at
            },
            handler: async (request, response, context) => {
              const { record } = context
              if (record) {
                await record.update({ read_at: null })
                return {
                  record: record.toJSON(context.currentAdmin),
                  notice: { message: 'Отмечено как непрочитанное', type: 'success' }
                }
              }
              return { record }
            }
          },
          markAllAsRead: {
            actionType: 'bulk',
            icon: 'CheckSquare',
            isVisible: true,
            handler: async (request, response, context) => {
              const { records } = context
              if (records && records.length) {
                await Promise.all(records.map(record => record.update({ read_at: Date.now() })))
                return {
                  records: records.map(record => record.toJSON(context.currentAdmin)),
                  notice: { message: `${records.length} уведомлений отмечено как прочитанные`, type: 'success' }
                }
              }
              return { records }
            }
          }
        }
      }
    },
    {
      resource: Order,
      options: {
        navigation: { name: 'Управление', icon: 'ShoppingCart' },
        listProperties: ['order_code', 'mpn', 'created_at', 'qty', 'customer_name', 'status'],
        showProperties: ['order_code', 'created_at', 'customer_name', 'customer_email', 'customer_contact', 'mpn', 'manufacturer', 'qty', 'pricing_snapshot', 'dealer_links', 'status', 'status_comment', 'status_history', 'meta'],
        editProperties: [],
        filterProperties: ['order_code', 'customer_email', 'mpn', 'status'],
        sort: { sortBy: 'created_at', direction: 'desc' },
        properties: {
          pricing_snapshot: { type: 'mixed' },
          dealer_links: { type: 'mixed' },
          mpn: {},
          customer_contact: { type: 'mixed' },
          status_history: { type: 'mixed' },
          // Show raw meta JSON so admin can see user-submitted comment and other details
          meta: { type: 'mixed' },
          status: {
            availableValues: [
              { value: 'pending', label: 'Новый' },
              { value: 'processing', label: 'В обработке' },
              { value: 'completed', label: 'Завершён' },
              { value: 'cancelled', label: 'Отменён' }
            ]
          }
        },
        actions: {
          export: { isVisible: true },
          new: { isAccessible: false, isVisible: false },
          edit: { isAccessible: false, isVisible: false },
          delete: { isAccessible: false, isVisible: false },
          bulkDelete: { isAccessible: false, isVisible: false },
          updateStatus: { isAccessible: false, isVisible: false }
        }
      }
    },
    {
      resource: ApiHealth,
      options: {
        navigation: { name: 'Система', icon: 'Activity' },
        listProperties: ['service', 'status', 'last_check', 'response_time_ms', 'success_rate_24h'],
        showProperties: ['service', 'status', 'last_check', 'response_time_ms', 'success_rate_24h', 'error_message'],
        editProperties: ['service', 'status'],
        actions: { new: { isVisible: false }, delete: { isVisible: false } },
        properties: {
          service: {
            availableValues: [
              { value: 'digikey', label: 'DigiKey' },
              { value: 'mouser', label: 'Mouser' },
              { value: 'farnell', label: 'Farnell' },
              { value: 'tme', label: 'TME' }
            ]
          },
          status: {
            availableValues: [
              { value: 'online', label: '🟢 Online' },
              { value: 'offline', label: '🔴 Offline' },
              { value: 'degraded', label: '🟡 Degraded' }
            ]
          }
        }
      }
    },
    {
      resource: ApiKey,
      options: {
        navigation: { name: 'Система', icon: 'Key' },
        listProperties: ['service', 'key_name', 'is_active', 'expires_at', 'last_used'],
        showProperties: ['service', 'key_name', 'key_value', 'is_active', 'expires_at', 'last_used'],
        editProperties: ['service', 'key_name', 'key_value', 'is_active', 'expires_at'],
        actions: adminOnlyActions,
        properties: {
          key_value: { type: 'password', isVisible: { list: false, filter: false, show: true, edit: true } },
          service: {
            availableValues: [
              { value: 'digikey', label: 'DigiKey' },
              { value: 'mouser', label: 'Mouser' },
              { value: 'farnell', label: 'Farnell' },
              { value: 'tme', label: 'TME' },
              { value: 'oemstrade', label: 'OEMstrade' }
            ]
          }
        }
      }
    },
    {
      resource: StaticPage,
      options: {
        navigation: { name: 'Контент', icon: 'FileText' },
        listProperties: ['title', 'slug', 'is_published', 'position', 'section', 'sort_order'],
        showProperties: ['title', 'slug', 'content', 'meta_description', 'is_published', 'position', 'section', 'sort_order', 'created_at', 'updated_at'],
        editProperties: ['title', 'slug', 'content', 'meta_description', 'is_published', 'position', 'section', 'sort_order'],
        properties: {
          content: { type: 'textarea', props: { rows: 15 } },
          position: {
            availableValues: [
              { value: 'header', label: 'Шапка' },
              { value: 'footer', label: 'Подвал' },
              { value: 'both', label: 'Шапка и подвал' }
            ]
          },
          section: {
            availableValues: [
              { value: 'about', label: 'О компании' },
              { value: 'help', label: 'Помощь' },
              { value: 'info', label: 'Информация' }
            ]
          }
        }
      }
    },
    {
      resource: ManualProduct,
      options: {
        navigation: { name: 'Товары', icon: 'Package' },
        listProperties: ['mpn', 'manufacturer', 'price', 'stock', 'is_active', 'created_at'],
        showProperties: ['mpn', 'manufacturer', 'description', 'price', 'currency', 'region', 'stock', 'image_url', 'datasheet_url', 'is_active', 'category', 'technical_specs'],
        editProperties: ['mpn', 'manufacturer', 'description', 'price', 'currency', 'region', 'stock', 'image_url', 'datasheet_url', 'is_active', 'category', 'technical_specs'],
        sort: { sortBy: 'created_at', direction: 'desc' },
        properties: {
          mpn: {
            isRequired: true,
            description: 'Номер детали производителя (Manufacturer Part Number). Должен быть уникальным. Пример: CRCW040210K0FKED'
          },
          manufacturer: {
            isRequired: true,
            description: 'Название производителя. Пример: Vishay, Texas Instruments, STMicroelectronics'
          },
          description: {
            type: 'textarea',
            props: { rows: 3 },
            description: 'Подробное описание товара. Будет отображаться в карточке товара'
          },
          price: {
            type: 'number',
            props: { step: 0.01 },
            description: 'Цена за единицу товара. Используется для отображения в результатах поиска'
          },
          currency: {
            availableValues: [
              { value: 'RUB', label: 'Рубль (RUB)' },
              { value: 'USD', label: 'Доллар (USD)' },
              { value: 'EUR', label: 'Евро (EUR)' },
              { value: 'GBP', label: 'Фунт стерлингов (GBP)' },
              { value: 'CNY', label: 'Юань (CNY)' },
              { value: 'JPY', label: 'Иена (JPY)' }
            ],
            description: 'Валюта цены товара'
          },
          region: {
            availableValues: [
              { value: 'RU', label: 'Россия' },
              { value: 'US', label: 'США' },
              { value: 'EU', label: 'Европа' },
              { value: 'GLOBAL', label: 'Глобально' }
            ]
          },
          stock: {
            type: 'number',
            props: { min: 0 }
          },
          image_url: {
            props: { placeholder: 'https://example.com/image.jpg или нажмите "Загрузить" в CJS-режиме' }
          },
          datasheet_url: {
            props: { placeholder: 'https://example.com/datasheet.pdf или нажмите "Загрузить" в CJS-режиме' }
          },
          is_active: { type: 'boolean' },
          category: {
            availableValues: [
              { value: 'Resistors', label: 'Резисторы' },
              { value: 'Capacitors', label: 'Конденсаторы' },
              { value: 'Transistors', label: 'Транзисторы' },
              { value: 'ICs', label: 'Микросхемы' },
              { value: 'Connectors', label: 'Разъемы' },
              { value: 'Other', label: 'Прочее' }
            ]
          },
          technical_specs: {
            type: 'textarea',
            props: { rows: 8 },
            description: 'Технические характеристики в формате JSON: {"Resistance":"10kΩ","Tolerance":"±1%"}. Табличный редактор доступен в CJS-режиме.'
          }
        }
      }
    },
    // TEMP: disable ProjectStat resource to confirm it is not causing login error "date.includes is not a function"
    // {
    //   resource: ProjectStat,
    //   options: {
    //     navigation: { name: 'Статистика', icon: 'TrendingUp' },
    //     listProperties: ['date', 'total_searches', 'cache_hits', 'live_searches', 'total_orders', 'avg_response_time_ms'],
    //     actions: { new: { isVisible: false }, edit: { isVisible: false }, delete: { isVisible: false } },
    //     sort: { sortBy: 'date', direction: 'desc' },
    //     // Важно: фильтр по полю date отключаем, чтобы избежать client-side ошибок .includes на нестроковых значениях
    //     filterProperties: ['total_searches', 'cache_hits', 'live_searches', 'total_orders', 'avg_response_time_ms'],
    //     properties: {
    //       date: { type: 'date', isVisible: { list: true, filter: false, show: true, edit: false } }
    //     }
    //   }
    // },
    {
      resource: AdminUser,
      options: {
        navigation: { name: 'Система', icon: 'Users' },
        listProperties: ['email', 'name', 'role', 'is_active', 'created_at'],
        showProperties: ['email', 'name', 'role', 'is_active', 'created_at'],
        editProperties: ['email', 'name', 'password_hash', 'role', 'is_active'],
        actions: adminOnlyActions,
        properties: {
          password_hash: { type: 'password', isVisible: { list: false, filter: false, show: false, edit: true } },
          role: { availableValues: [ { value: 'admin', label: 'Администратор' }, { value: 'moderator', label: 'Модератор' } ] }
        }
      }
    }
  ],
  rootPath: '/admin',
  dashboard: {
    handler: async () => {
      const [ordersCount, pendingCount, processingCount, completedCount] = await Promise.all([
        Order.count(),
        Order.count({ where: { status: 'pending' } }),
        Order.count({ where: { status: 'processing' } }),
        Order.count({ where: { status: 'completed' } })
      ])

      const health = await ApiHealth.findAll()
      const healthSummary = health.map(h => ({ service: h.service, status: h.status, last_check: h.last_check, response_time_ms: h.response_time_ms }))

      const pages = await StaticPage.count({ where: { is_published: true } })

      return {
        stats: {
          orders: { total: ordersCount, pending: pendingCount, processing: processingCount, completed: completedCount },
          staticPagesPublished: pages
        },
        health: healthSummary
      }
    },
    component: false
  },
  branding: { companyName: 'Платформа компонентов', logo: false, softwareBrothers: false, theme: { colors: { primary100: '#1976d2' } } },
  // Switch to English locale to avoid missing i18n resources causing runtime issues on login
  locale: { language: 'en' }
}

export const adminJs = new AdminJS(adminOptions)

const authenticate = async (email, password) => {
  const user = await AdminUser
    .findOne({
      where: { email, is_active: true },
      // avoid fetching DATETIME columns to bypass sqlite DATE.parse bug (date.includes)
      attributes: ['id', 'email', 'password_hash', 'name', 'role']
    })
    .catch((err) => {
      console.warn('[admin/auth] user lookup failed')
      return null
    })
  if (!user) {
    console.warn('[admin/auth] authentication rejected')
    return null
  }
  const ok = await user.verifyPassword(password)
  if (ok) {
    console.log('[admin/auth] login success', { adminId: user.id })
    return { id: user.id, email: user.email, name: user.name, role: user.role }
  }
  console.warn('[admin/auth] authentication rejected')
  return null
}

export const adminRouter = AdminJSExpress.buildAuthenticatedRouter(
  adminJs,
  { authenticate, cookiePassword: process.env.ADMIN_COOKIE_SECRET || 'deep-agg-cookie-secret-change-in-production' },
  null,
  {
    resave: false,
    saveUninitialized: false,
    secret: process.env.ADMIN_SESSION_SECRET || 'deep-agg-admin-secret-change-in-production',
    cookie: { httpOnly: true, secure: process.env.NODE_ENV === 'production' }
  }
)

if (process.env.NODE_ENV === 'production') {
  const cookieWeak = !process.env.ADMIN_COOKIE_SECRET || process.env.ADMIN_COOKIE_SECRET.includes('change-in-production')
  const sessionWeak = !process.env.ADMIN_SESSION_SECRET || process.env.ADMIN_SESSION_SECRET.includes('change-in-production')
  if (cookieWeak || sessionWeak) {
    console.warn('[admin] Weak admin secrets detected in production. Please set ADMIN_COOKIE_SECRET and ADMIN_SESSION_SECRET.')
  }
}

export { sequelize, AdminUser, Order, ApiHealth, ApiKey, StaticPage, ManualProduct, ProjectStat, AdminNotification, Setting }
