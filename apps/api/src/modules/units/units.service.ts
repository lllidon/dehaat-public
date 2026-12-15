import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { tenantModel } from '../../common/tenant-model';
import { TenantRequest } from '../../common/tenant-request';
import { BusinessUnitSchema } from './units.schema';
import { UnitDto } from './units.dto';

@Injectable()
export class UnitsService {
  async list(request: TenantRequest) {
    const units = tenantModel<any>(request.tenantConnection, 'BusinessUnit', BusinessUnitSchema, 'units');
    const systemUnits = [
      { code: 'kg', name: 'کیلوگرم', symbol: 'kg', dimension: 'mass' },
      { code: 'basket', name: 'سبد', symbol: 'سبد', dimension: 'package' },
      { code: 'box', name: 'جعبه', symbol: 'جعبه', dimension: 'package' },
      { code: 'carton', name: 'کارتن', symbol: 'کارتن', dimension: 'package' },
    ];
    const now = new Date();
    await units.init();
    await units.bulkWrite(systemUnits.map((unit) => ({
      updateOne: {
        filter: { code: unit.code },
        update: {
          $set: { name: unit.name, symbol: unit.symbol, dimension: unit.dimension, isSystem: true, isActive: true, updatedAt: now },
          $setOnInsert: { code: unit.code, createdAt: now },
        },
        upsert: true,
      },
    })), { ordered: false });
    const rows = await units.find({ isActive: true }).lean().exec();
    const priority = ['kg', 'basket', 'box', 'carton'];
    return rows.sort((a: any, b: any) => {
      const ai = priority.indexOf(a.code);
      const bi = priority.indexOf(b.code);
      if (ai !== -1 || bi !== -1) return (ai === -1 ? Number.MAX_SAFE_INTEGER : ai) - (bi === -1 ? Number.MAX_SAFE_INTEGER : bi);
      return String(a.dimension).localeCompare(String(b.dimension)) || String(a.name).localeCompare(String(b.name), 'fa');
    });
  }

  async create(request: TenantRequest, input: UnitDto) {
    const units = tenantModel<any>(request.tenantConnection, 'BusinessUnit', BusinessUnitSchema, 'units');
    await units.init();
    try {
      return await units.create({ ...input, code: input.code.trim().toLowerCase(), isSystem: false, isActive: true });
    } catch (error) {
      if (this.isDuplicateKey(error)) throw new ConflictException('کد این واحد قبلاً تعریف شده است.');
      throw error;
    }
  }

  async update(request: TenantRequest, code: string, input: Partial<UnitDto>) {
    const units = tenantModel<any>(request.tenantConnection, 'BusinessUnit', BusinessUnitSchema, 'units');
    const unit = await units.findOne({ code, isActive: true }).exec();
    if (!unit) throw new NotFoundException('واحد کالا پیدا نشد.');
    if (unit.isSystem && input.dimension && input.dimension !== unit.dimension) {
      throw new ConflictException('بُعد واحدهای استاندارد قابل تغییر نیست.');
    }
    unit.set(Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined)));
    try {
      return await unit.save();
    } catch (error) {
      if (this.isDuplicateKey(error)) throw new ConflictException('کد واحد تکراری است.');
      throw error;
    }
  }

  async deactivate(request: TenantRequest, code: string) {
    const units = tenantModel<any>(request.tenantConnection, 'BusinessUnit', BusinessUnitSchema, 'units');
    const unit = await units.findOne({ code, isActive: true }).exec();
    if (!unit) throw new NotFoundException('واحد کالا پیدا نشد.');
    if (unit.isSystem) throw new ConflictException('واحد استاندارد قابل حذف نیست.');
    const products = request.tenantConnection.collection('business_products');
    if (await products.countDocuments({ $or: [{ baseUnitCode: code }, { secondaryUnitCode: code }], archivedAt: null })) {
      throw new ConflictException('این واحد در تعریف یک یا چند محصول استفاده شده است.');
    }
    unit.isActive = false;
    await unit.save();
    return { success: true };
  }

  private isDuplicateKey(error: unknown) {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
  }
}
