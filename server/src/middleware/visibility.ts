import { Response, NextFunction } from 'express';
import { AuthRequest } from './auth';

/**
 * 群組可見性過濾器
 * 根據使用者的群組，過濾可見的內容
 */
export function visibilityFilter(req: AuthRequest, _res: Response, next: NextFunction) {
  if (!req.user) {
    return next();
  }

  // Admin 可以看到所有內容
  if (req.user.role === 'admin') {
    req.visibilityCondition = '1=1';
    req.visibilityParams = [];
    return next();
  }

  const groupId = req.user.group_id;

  // 一般使用者：可見公開內容 + 所屬群組內容
  if (groupId) {
    req.visibilityCondition = `(visibility = 'public' OR (visibility = 'group' AND ($1 = ANY(visible_groups) OR group_id = $1)))`;
    req.visibilityParams = [groupId];
  } else {
    req.visibilityCondition = `visibility = 'public'`;
    req.visibilityParams = [];
  }

  next();
}

// 擴展 Request 類型
declare global {
  namespace Express {
    interface Request {
      visibilityCondition?: string;
      visibilityParams?: any[];
    }
  }
}
