/**
 * Stat sheet upload endpoint (Administrator only).
 *
 *   - POST /games/:gameId/stat-sheet  import a filled-in stat sheet (.xlsx)
 *
 * Body: `{ fileBase64, filename? }`. On success returns 200 with the recorded
 * score and counts. A sheet with problems is rejected with 422 and
 * `details.problems` listing each one; nothing is saved.
 */
import { Router } from 'express';
import { authenticate, authorizeRequest, type ResourceResolver } from '../middleware/auth.js';
import { ValidationError } from '../../domain/errors.js';
import { statSheetUploadService } from '../../services/statSheetUploadService.js';
import { asyncHandler, param, readBody, readOptionalString, readString } from './helpers.js';

const adminResource: ResourceResolver = () => ({ kind: 'admin' });

export function createStatSheetRouter(): Router {
  const router = Router();
  router.post(
    '/:gameId/stat-sheet',
    authenticate(),
    authorizeRequest('create', adminResource),
    asyncHandler(async (req, res) => {
      const body = readBody(req);
      const filename = readOptionalString(body, 'filename');
      if (filename !== undefined && !/\.xlsx$/i.test(filename)) {
        throw new ValidationError('Upload the stat sheet as an Excel (.xlsx) file.', {
          field: 'filename',
        });
      }
      const buffer = Buffer.from(readString(body, 'fileBase64'), 'base64');
      if (buffer.length === 0) {
        throw new ValidationError('The uploaded file is empty.', { field: 'fileBase64' });
      }
      const result = await statSheetUploadService.importStatSheet(
        param(req.params.gameId),
        buffer,
      );
      res.status(200).json(result);
    }),
  );
  return router;
}
