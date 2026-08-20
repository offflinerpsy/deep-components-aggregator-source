/**
 * Admin API for markup management
 * Управление наценкой через админку
 */

import { getMarkupPercentage, setMarkupPercentage } from '../src/pricing/markup.mjs';

export function mountAdminMarkupRoutes(app, { db, logger, requireAdmin }) {
  // GET /api/admin/markup - получить текущую наценку
  app.get('/api/admin/markup', requireAdmin, async (req, res) => {
    try {
      const markup = getMarkupPercentage(db);
      res.json({
        ok: true,
        markup_percentage: markup,
        message: `Текущая наценка: ${markup}%`
      });
    } catch (error) {
      logger.error({ error: error.message }, 'Failed to get markup percentage');
      res.status(500).json({
        ok: false,
        error: 'Failed to get markup percentage'
      });
    }
  });

  // POST /api/admin/markup - обновить наценку
  app.post('/api/admin/markup', requireAdmin, async (req, res) => {
    try {
      const { markup_percentage } = req.body;

      if (typeof markup_percentage !== 'number' || !Number.isFinite(markup_percentage) || markup_percentage < -99 || markup_percentage > 1000) {
        return res.status(400).json({
          ok: false,
          error: 'Markup percentage must be a number between -99 and 1000'
        });
      }

      try {
        const result = setMarkupPercentage(db, markup_percentage);
        res.json({
          ok: true,
          markup_percentage: result.markup_percentage,
          message: `Корректировка цены обновлена: ${result.markup_percentage}%`
        });
      } catch (error) {
        res.status(500).json({
          ok: false,
          error: 'Failed to update markup percentage'
        });
      }
    } catch (error) {
      logger.error({ error: error.message }, 'Failed to update markup percentage');
      res.status(500).json({
        ok: false,
        error: 'Failed to update markup percentage'
      });
    }
  });
}
