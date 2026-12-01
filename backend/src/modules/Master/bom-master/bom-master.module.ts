import { Module } from '@nestjs/common';
import { BomMasterController } from './controllers/bom-master.controller';
import { BomMasterService } from './services/bom-master.service';
import { BomTransactionController } from './controllers/bom-transaction.controller';
import { BomTransactionService } from './services/bom-transaction.service';
import { PrismaModule } from '../../../infrastructure/prisma/prisma.module';

@Module({
    imports: [PrismaModule],
    controllers: [BomMasterController, BomTransactionController],
    providers: [BomMasterService, BomTransactionService],
    exports: [BomMasterService, BomTransactionService]
})
export class BomMasterModule {}
