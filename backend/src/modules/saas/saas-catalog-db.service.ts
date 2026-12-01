import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { SAAS_CATALOG_CONFIG } from './saas-catalog.config';

@Injectable()
export class SaasCatalogDbService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Idempotently ensures core products, add-ons, plans, limits, and trial config
   * exist in PostgreSQL when seeding or fetching DB-backed SaaS plans.
   */
  async ensureCatalogSeeded() {
    for (const p of SAAS_CATALOG_CONFIG.products) {
      const product = await this.prisma.saasProduct.upsert({
        where: { code: p.code },
        update: {
          name: p.name,
          tagline: p.tagline,
          monthlyPricePaise: p.monthlyBasePriceInr * 100,
          annualPricePaise: p.annualBasePriceInr * 100,
          isActive: true,
          metadata: {
            baseLimits: p.baseLimits,
            capabilities: p.capabilities,
          } as Prisma.InputJsonValue,
        },
        create: {
          code: p.code,
          name: p.name,
          tagline: p.tagline,
          monthlyPricePaise: p.monthlyBasePriceInr * 100,
          annualPricePaise: p.annualBasePriceInr * 100,
          isActive: true,
          metadata: {
            baseLimits: p.baseLimits,
            capabilities: p.capabilities,
          } as Prisma.InputJsonValue,
        },
      });

      const productAddons = SAAS_CATALOG_CONFIG.addons.filter(
        (a) => a.parentProduct === p.code,
      );
      for (const addon of productAddons) {
        await this.prisma.saasProductAddon.upsert({
          where: { addonCode: addon.addonCode },
          update: {
            name: addon.name,
            description: addon.description,
            isStandaloneEligible: addon.isStandaloneEligible,
            monthlyPricePaise: addon.monthlyPriceInr * 100,
            annualPricePaise: addon.annualPriceInr * 100,
            quotaDelta: (addon.quotaDelta || {}) as Prisma.InputJsonValue,
            isActive: true,
          },
          create: {
            productId: product.id,
            addonCode: addon.addonCode,
            name: addon.name,
            description: addon.description,
            isStandaloneEligible: addon.isStandaloneEligible,
            monthlyPricePaise: addon.monthlyPriceInr * 100,
            annualPricePaise: addon.annualPriceInr * 100,
            quotaDelta: (addon.quotaDelta || {}) as Prisma.InputJsonValue,
            isActive: true,
          },
        });
      }
    }

    for (const combo of Object.values(SAAS_CATALOG_CONFIG.combinations)) {
      const sumMonthlyPaise = combo.products.reduce((s, code) => {
        const prod = SAAS_CATALOG_CONFIG.products.find((item) => item.code === code)!;
        return s + prod.monthlyBasePriceInr * 100;
      }, 0);
      const sumAnnualPaise = combo.products.reduce((s, code) => {
        const prod = SAAS_CATALOG_CONFIG.products.find((item) => item.code === code)!;
        return s + prod.annualBasePriceInr * 100;
      }, 0);

      const plan = await this.prisma.saasSubscriptionPlan.upsert({
        where: { code: `${combo.code}_STANDARD` },
        update: {
          name: `${combo.label} - Standard`,
          description: combo.summary,
          combinationCode: combo.code,
          includedProducts: combo.products,
          bundleDiscountPct: combo.bundleDiscountPct,
          monthlyBasePricePaise: sumMonthlyPaise,
          annualBasePricePaise: sumAnnualPaise,
          isActive: true,
        },
        create: {
          code: `${combo.code}_STANDARD`,
          name: `${combo.label} - Standard`,
          description: combo.summary,
          combinationCode: combo.code,
          includedProducts: combo.products,
          bundleDiscountPct: combo.bundleDiscountPct,
          monthlyBasePricePaise: sumMonthlyPaise,
          annualBasePricePaise: sumAnnualPaise,
          isActive: true,
        },
      });

      await this.prisma.saasPlanFeatureLimit.upsert({
        where: { planId_featureKey: { planId: plan.id, featureKey: 'bundle_discount_pct' } },
        update: { limitValue: combo.bundleDiscountPct, isEnabled: true },
        create: {
          planId: plan.id,
          featureKey: 'bundle_discount_pct',
          featureName: 'Bundle Discount Percentage',
          limitValue: combo.bundleDiscountPct,
          limitUnit: '%',
          isEnabled: true,
        },
      });
    }

    await this.prisma.saasTrialConfig.upsert({
      where: { code: 'DEFAULT' },
      update: {},
      create: {
        code: 'DEFAULT',
        enabled: SAAS_CATALOG_CONFIG.trialPolicy.enabled,
        durationDays: SAAS_CATALOG_CONFIG.trialPolicy.durationDays,
        requiresPaymentMethod: SAAS_CATALOG_CONFIG.trialPolicy.requiresPaymentMethod,
        maxSeats: 5,
        maxDevices: 5,
        maxFacilities: 1,
        allowedProducts: ['ERP', 'CMMS', 'IOT_SCADA'],
      },
    });
  }

  async getTrialConfig() {
    const existing = await this.prisma.saasTrialConfig.findUnique({
      where: { code: 'DEFAULT' },
    });
    if (existing) return existing;
    return this.prisma.saasTrialConfig.create({
      data: {
        code: 'DEFAULT',
        enabled: SAAS_CATALOG_CONFIG.trialPolicy.enabled,
        durationDays: SAAS_CATALOG_CONFIG.trialPolicy.durationDays,
        requiresPaymentMethod: false,
        maxSeats: 5,
        maxDevices: 5,
        maxFacilities: 1,
        allowedProducts: ['ERP', 'CMMS', 'IOT_SCADA'],
      },
    });
  }

  async listDatabaseCatalog() {
    const [products, plans, trialConfig] = await Promise.all([
      this.prisma.saasProduct.findMany({
        where: { isActive: true },
        include: { addons: { where: { isActive: true } } },
        orderBy: { code: 'asc' },
      }),
      this.prisma.saasSubscriptionPlan.findMany({
        where: { isActive: true, isPublic: true },
        include: { featureLimits: true },
        orderBy: { code: 'asc' },
      }),
      this.getTrialConfig(),
    ]);

    return {
      products,
      plans,
      trialConfig,
      configFallback: SAAS_CATALOG_CONFIG,
    };
  }
}

