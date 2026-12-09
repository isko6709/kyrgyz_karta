import { describe, it, expect } from 'vitest';
import { campaigns, campaignsForYear, campaignForEvent, events } from './data';

describe('campaigns data & helpers', () => {
  it('links every CampaignRoute.eventId to an existing event and validates coordinates', () => {
    const eventIds = new Set(events.map((e) => e.id));
    expect(campaigns.length).toBeGreaterThan(0);

    for (const c of campaigns) {
      expect(eventIds.has(c.eventId)).toBe(true);
      expect(c.waypoints.length).toBeGreaterThanOrEqual(2);
      for (const [lat, lng] of c.waypoints) {
        expect(lat).toBeGreaterThanOrEqual(-90);
        expect(lat).toBeLessThanOrEqual(90);
        expect(lng).toBeGreaterThanOrEqual(-180);
        expect(lng).toBeLessThanOrEqual(180);
      }
      if (c.secondaryBranch) {
        expect(c.secondaryBranch.waypoints.length).toBeGreaterThanOrEqual(2);
        for (const [lat, lng] of c.secondaryBranch.waypoints) {
          expect(lat).toBeGreaterThanOrEqual(-90);
          expect(lat).toBeLessThanOrEqual(90);
          expect(lng).toBeGreaterThanOrEqual(-180);
          expect(lng).toBeLessThanOrEqual(180);
        }
      }
    }
  });

  it('returns active historical campaigns for 840 and converging armies for 751 (Battle of Talas)', () => {
    const c840 = campaignsForYear(840);
    expect(c840.some((c) => c.eventId === 15 && c.targetLabel.includes('Орду-Балык'))).toBe(true);

    const c751 = campaignsForYear(751);
    const talas = c751.find((c) => c.eventId === 12);
    expect(talas).toBeDefined();
    expect(talas?.secondaryBranch).toBeDefined();
    expect(campaignForEvent(12)?.id).toBe(talas?.id);
  });
});
