import { Module, forwardRef } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PrismaModule } from '../../infrastructure/prisma/prisma.module';
import { AccessControlModule } from '../access-control/access-control.module';
import { PurchaseOrderModule } from '../Purchase/purchase-order/purchase-order.module';
import { EmployeeMasterModule } from '../Master/employee-master/employee-master.module';
import { IntegrationConfigService } from './integration.config';
import { CmmsClientService } from './cmms-client.service';
import { ServiceAuthGuard } from './service-auth.guard';
import { IntegrationService } from './integration.service';
import { IntegrationController } from './integration.controller';

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    AccessControlModule,
    PurchaseOrderModule,
    forwardRef(() => EmployeeMasterModule),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => ({
        secret: configService.get<string>('jwt.secret') || 'secret',
      }),
      inject: [ConfigService],
    }),
  ],
  controllers: [IntegrationController],
  providers: [
    IntegrationConfigService,
    CmmsClientService,
    ServiceAuthGuard,
    IntegrationService,
  ],
  exports: [
    IntegrationConfigService,
    CmmsClientService,
    IntegrationService,
    ServiceAuthGuard,
  ],
})
export class IntegrationModule {}

