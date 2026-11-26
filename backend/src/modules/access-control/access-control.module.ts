import { Module } from '@nestjs/common';
import { AccessControlService } from './access-control.service';
import {
  AccessControlController,
  EmployeesAliasController,
} from './access-control.controller';

@Module({
  controllers: [AccessControlController, EmployeesAliasController],
  providers: [AccessControlService],
  exports: [AccessControlService],
})
export class AccessControlModule {}
