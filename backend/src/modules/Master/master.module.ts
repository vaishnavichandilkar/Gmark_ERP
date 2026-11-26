import { Module } from '@nestjs/common';
import { GroupMasterModule } from './group-master/group-master.module';
import { AccountMasterModule } from './account-master/account-master.module';
import { ProductMasterModule } from './product-master/product-master.module';
import { UnitMasterModule } from './unit-master/unit-master.module';
import { CategoryMasterModule } from './category-master/category-master.module';
import { HsnMasterModule } from './hsn-master/hsn-master.module';
<<<<<<< Updated upstream
=======
import { EmployeeMasterModule } from './employee-master/employee-master.module';
import { DepartmentMasterModule } from './department-master/department-master.module';
import { CostCentreMasterModule } from './cost-centre-master/cost-centre-master.module';
import { ShiftMasterModule } from './shift-master/shift-master.module';
import { AssetMasterModule } from './asset-master/asset-master.module';
>>>>>>> Stashed changes

@Module({
  imports: [
    GroupMasterModule,
    AccountMasterModule,
    ProductMasterModule,
    UnitMasterModule,
    CategoryMasterModule,
    HsnMasterModule,
<<<<<<< Updated upstream
=======
    EmployeeMasterModule,
    DepartmentMasterModule,
    CostCentreMasterModule,
    ShiftMasterModule,
    AssetMasterModule,
>>>>>>> Stashed changes
  ],
})
export class MasterModule {}
