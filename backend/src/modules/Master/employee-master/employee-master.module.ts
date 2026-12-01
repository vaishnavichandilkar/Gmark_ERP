import { Module, forwardRef } from '@nestjs/common';
import { EmployeeMasterController } from './employee-master.controller';
import { EmployeeMasterService } from './employee-master.service';
import { PrismaModule } from '../../../infrastructure/prisma/prisma.module';
import { IntegrationModule } from '../../integration/integration.module';

@Module({
    imports: [PrismaModule, forwardRef(() => IntegrationModule)],
    controllers: [EmployeeMasterController],
    providers: [EmployeeMasterService],
    exports: [EmployeeMasterService],
})
export class EmployeeMasterModule { }
