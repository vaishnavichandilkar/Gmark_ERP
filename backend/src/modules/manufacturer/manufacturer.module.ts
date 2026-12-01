import { Module } from '@nestjs/common';
import { ManufacturerController } from './manufacturer.controller';
import { LabelGeneratorService } from './label-generator.service';
import { PackageService } from './package.service';
import { WeighingDeviceService } from './weighing-device.service';

@Module({
    controllers: [ManufacturerController],
    providers: [
        LabelGeneratorService,
        PackageService,
        WeighingDeviceService,
    ],
    exports: [
        LabelGeneratorService,
        PackageService,
        WeighingDeviceService,
    ],
})
export class ManufacturerModule {}
