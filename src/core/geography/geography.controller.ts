import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Model } from 'mongoose';
import { CityRecord, ProvinceRecord } from './infrastructure/persistence/geography.schema';

@ApiTags('Geography')
@Controller('geography')
export class GeographyController {
  constructor(
    @InjectModel(ProvinceRecord.name) private readonly provinces: Model<ProvinceRecord>,
    @InjectModel(CityRecord.name) private readonly cities: Model<CityRecord>,
  ) {}

  @Get('provinces')
  @ApiOperation({ summary: 'List active provinces from the geography database.' })
  @ApiOkResponse({ description: 'Province code and name list.' })
  provincesList() {
    return this.provinces.find({ $or: [{ isActive: true }, { isActive: { $exists: false } }] }).select({ _id: 0, code: 1, name: 1, latitude: 1, longitude: 1 })
      .sort({ name: 1 }).lean().exec();
  }

  @Get('provinces/:provinceCode/cities')
  @ApiOperation({ summary: 'List active cities belonging to a province.' })
  @ApiOkResponse({ description: 'City code and name list.' })
  async citiesList(@Param('provinceCode') provinceCode: string) {
    if (!/^\d{1,10}$/.test(provinceCode)) throw new NotFoundException('Province not found.');
    const province = await this.provinces.findOne({ code: provinceCode, $or: [{ isActive: true }, { isActive: { $exists: false } }] })
      .select({ _id: 0, code: 1 }).lean().exec();
    if (!province) throw new NotFoundException('Province not found.');
    return this.cities.find({ provinceCode, $or: [{ isActive: true }, { isActive: { $exists: false } }] })
      .select({ _id: 0, code: 1, name: 1, provinceCode: 1, latitude: 1, longitude: 1 }).sort({ name: 1 }).lean().exec();
  }
}
