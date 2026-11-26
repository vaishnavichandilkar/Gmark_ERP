import { Module } from '@nestjs/common';
import { AssetMasterController } from './asset-master.controller';
import { AssetMasterService } from './asset-master.service';
import { PrismaModule } from '../../../infrastructure/prisma/prisma.module';

@Module({
    imports: [PrismaModule],
    controllers: [AssetMasterController],
    providers: [AssetMasterService],
    exports: [AssetMasterService],
})
export class AssetMasterModule { }
