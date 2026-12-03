import { createProxyService, registerService } from '@webext-core/proxy-service';
import { setBadgeStatus } from '../service.js';
import type { StatusInfo } from '../types.js';

class BadgeService {
    async setStatus(status: StatusInfo): Promise<void> {
        setBadgeStatus(status);
    }
}

const BADGE_SERVICE_KEY = 'BadgeService';

export function registerBadgeService(): void {
    registerService(BADGE_SERVICE_KEY, new BadgeService());
}

export function getBadgeService(): BadgeService {
    return createProxyService<BadgeService>(BADGE_SERVICE_KEY);
}
