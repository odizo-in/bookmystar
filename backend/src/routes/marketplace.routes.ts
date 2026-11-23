import { Router } from 'express';
import { marketplaceController } from '../controllers/marketplace.controller';

const router = Router();

router.get('/creators', (req, res, next) => marketplaceController.listCreators(req, res, next));
router.get('/creators/:idOrHandle', (req, res, next) => marketplaceController.getCreator(req, res, next));
router.get('/categories', (req, res, next) => marketplaceController.getCategories(req, res, next));

export default router;
