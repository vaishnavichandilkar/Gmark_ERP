/**
 * Phase 2 Comprehensive Test Suite:
 * Audit and Correct Inventory Serial Number, Discarded Label, Dispatch and Total Sales Quantity Logic
 *
 * Test Checklist (per User Requirement 7):
 * 1. Register package.
 * 2. Discard its original label.
 * 3. Generate a replacement label.
 * 4. Verify inventory quantity remains unchanged (counts as 1 physical unit, not 2).
 * 5. Verify stock weight remains unchanged (counts as single package weight, not doubled).
 * 6. Dispatch the replacement package.
 * 7. Verify Total Sales Quantity increases exactly once.
 * 8. Scan the same barcode again and verify no duplicate sales (rejected).
 * 9. Verify discarded barcode is rejected.
 * 10. Verify Dashboard, Inventory Report, and package counts show consistent results.
 * 11. Test both weight-based and piece-based products.
 */

import { PrismaClient } from '@prisma/client';
import { LabelGeneratorService } from '../label-generator.service';
import { PackageService } from '../package.service';
import { ReportsService } from '../../Reports/reports.service';

const prisma = new PrismaClient();
const labelGeneratorService = new LabelGeneratorService();
const packageService = new PackageService(prisma as any, labelGeneratorService);
const reportsService = new ReportsService(prisma as any, {} as any);

let passed = 0;
let failed = 0;

function assert(condition: boolean, testName: string, detail?: string) {
    if (condition) {
        console.log(`  ✓ PASS: ${testName}`);
        passed++;
    } else {
        console.error(`  ✗ FAIL: ${testName}${detail ? ' -> ' + detail : ''}`);
        failed++;
    }
}

async function runPhase2TestSuite() {
    console.log('========================================================================');
    console.log('PHASE 2 COMPREHENSIVE VERIFICATION TEST SUITE');
    console.log('Inventory Serial Number, Discarded Label, Dispatch & Sales Quantity');
    console.log('========================================================================\n');

    const createdPackageIds: number[] = [];
    let createdWeightProductId: number | null = null;

    try {
        const sellerId = 1;

        // Ensure Seller 1 has a weight-based product (UOM KGS)
        const kgsUnit = await prisma.unitMaster.findFirst({
            where: { user_id: sellerId, gst_uom: 'KGS' },
        });

        if (!kgsUnit) {
            throw new Error('No KGS unit found for seller 1.');
        }

        const weightProduct: any = await prisma.product.create({
            data: {
                product_name: 'Phase 2 Industrial Rice Bag',
                product_code: 'P2-RICE-KG',
                uom_id: kgsUnit.id,
                hsn_code: '10063010',
                tax_rate: 5,
                category_id: '0c3e79c0-377a-417d-87b2-03c7e689451d',
                product_type: 'GOODS',
                status: 'ACTIVE',
                created_by: sellerId,
            } as any,
            include: { uom: true },
        });
        createdWeightProductId = weightProduct.id;

        // Piece-based product: Product 1 ("watch", UOM Length/CMS)
        const pieceProduct = await prisma.product.findUnique({
            where: { id: 1 },
            include: { uom: true },
        });

        if (!pieceProduct) {
            throw new Error('Product 1 not found for seller 1.');
        }

        console.log(`Test Context: Seller ID ${sellerId}`);
        console.log(`  Weight-Based Product: "${weightProduct.product_name}" (ID ${weightProduct.id}, GST UOM: ${weightProduct.uom?.gst_uom})`);
        console.log(`  Piece-Based Product:  "${pieceProduct.product_name}" (ID ${pieceProduct.id}, GST UOM: ${pieceProduct.uom?.gst_uom})\n`);

        // -------------------------------------------------------------
        // PART A: WEIGHT-BASED PRODUCT TEST CYCLE
        // -------------------------------------------------------------
        console.log('-------------------------------------------------------------');
        console.log('PART A: WEIGHT-BASED PRODUCT TEST CYCLE (Net Weight: 30.500 kg)');
        console.log('-------------------------------------------------------------');

        // Initial inventory baseline for weight-based product
        const baseReport = await reportsService.getInventoryReport(sellerId, { page: 1, limit: 1000 });
        const baseEntry = baseReport.data.find((i) => String(i.productId) === String(weightProduct.id));
        const basePurchaseQty = baseEntry?.purchaseQty || 0;
        const baseSalesQty = baseEntry?.salesQty || 0;
        const baseRemainingQty = baseEntry?.remainingQty || 0;

        const basePackagesSummary = await packageService.getPackages(sellerId, { productId: weightProduct.id });
        const baseTotalPackages = basePackagesSummary.summary.totalPackages;
        const baseTotalWeight = basePackagesSummary.summary.totalNetWeight;

        console.log(`Baseline: Purchase Qty=${basePurchaseQty}, Sales Qty=${baseSalesQty}, Remaining=${baseRemainingQty}, Packages=${baseTotalPackages}, Stock Wt=${baseTotalWeight}kg`);

        // TEST 1: Register Package
        console.log('\n[Test 1] Registering physical weight package (30.500 kg)...');
        const pkg1Weight = 30.5;
        const reg1 = await packageService.createPackage(sellerId, {
            productId: weightProduct.id,
            netWeight: pkg1Weight,
            weightUnit: 'kg',
            plantCode: 'AB',
            machineId: 'M01',
        });
        createdPackageIds.push(reg1.package.id);
        const pkg1Serial = reg1.package.serial_number;
        const pkg1Barcode = reg1.package.barcode_data;
        assert(reg1.success === true, 'Package 1 registered successfully');
        assert(reg1.package.label_status === 'CREATED', 'Package 1 labelStatus is CREATED');
        assert(reg1.package.inventory_status === 'IN_STOCK', 'Package 1 inventoryStatus is IN_STOCK');

        // Check Inventory Report immediately after registration
        const postReg1Report = await reportsService.getInventoryReport(sellerId, { page: 1, limit: 1000 });
        const postReg1Entry = postReg1Report.data.find((i) => String(i.productId) === String(weightProduct.id));
        assert(
            Math.abs(postReg1Entry!.purchaseQty - (basePurchaseQty + pkg1Weight)) < 0.01,
            `Report Purchase Qty increased by package weight (+${pkg1Weight}kg): from ${basePurchaseQty} to ${postReg1Entry?.purchaseQty}`,
        );
        assert(
            postReg1Entry!.salesQty === baseSalesQty,
            `Report Sales Qty unchanged before dispatch (${postReg1Entry?.salesQty})`,
        );

        // TEST 2 & 3: Discard Original Label and Generate Replacement Label
        console.log('\n[Test 2 & 3] Discarding original label & generating replacement label...');
        const replaceRes = await packageService.discardAndReplacePackage(sellerId, {
            previousPackageId: reg1.package.id,
            productId: weightProduct.id,
            netWeight: pkg1Weight, // Same physical package weight
            weightUnit: 'kg',
            plantCode: 'AB',
            machineId: 'M01',
        });
        createdPackageIds.push(replaceRes.package.id);
        const pkg2Serial = replaceRes.package.serial_number;
        const pkg2Barcode = replaceRes.package.barcode_data;

        assert(replaceRes.success === true, 'Replacement package created successfully');
        assert(pkg2Serial !== pkg1Serial, `Replacement received brand new serial: ${pkg2Serial} (Original: ${pkg1Serial})`);

        // Verify previous package status in DB
        const discardedPkgDb = await prisma.manufacturedPackage.findUnique({
            where: { id: reg1.package.id },
        });
        assert(discardedPkgDb !== null, 'Original package record retained in database for audit history');
        assert(discardedPkgDb?.labelStatus === 'DISCARDED', 'Original package labelStatus marked as DISCARDED');
        assert(discardedPkgDb?.inventoryStatus === 'CANCELLED', 'Original package inventoryStatus marked as CANCELLED');

        // TEST 4 & 5: Verify Inventory Quantity and Stock Weight remain unchanged (NO double-counting)
        console.log('\n[Test 4 & 5] Verifying physical package quantity and weight remain unchanged...');
        const postReplaceReport = await reportsService.getInventoryReport(sellerId, { page: 1, limit: 1000 });
        const postReplaceEntry = postReplaceReport.data.find((i) => String(i.productId) === String(weightProduct.id));

        assert(
            Math.abs(postReplaceEntry!.purchaseQty - (basePurchaseQty + pkg1Weight)) < 0.01,
            `CRITICAL: Purchase Qty unchanged after label replacement (counted once: ${postReplaceEntry?.purchaseQty}kg, NOT twice)`,
        );
        assert(
            Math.abs(postReplaceEntry!.remainingQty - (baseRemainingQty + pkg1Weight)) < 0.01,
            `CRITICAL: Remaining stock unchanged after replacement (${postReplaceEntry?.remainingQty}kg)`,
        );

        const postReplaceSummary = await packageService.getPackages(sellerId, { productId: weightProduct.id });
        assert(
            postReplaceSummary.summary.totalPackages === baseTotalPackages + 1,
            `Physical package count unchanged after replacement (+1 package total: ${postReplaceSummary.summary.totalPackages}, NOT +2)`,
        );
        assert(
            Math.abs(postReplaceSummary.summary.totalNetWeight - (baseTotalWeight + pkg1Weight)) < 0.01,
            `Physical total stock weight unchanged after replacement (+${pkg1Weight}kg total, NOT doubled)`,
        );

        // TEST 9: Verify Discarded Barcode is REJECTED
        console.log('\n[Test 9] Verifying discarded barcode scan-out is rejected...');
        let discardedRejected = false;
        let discardedErrorMsg = '';
        try {
            await packageService.scanOutPackage(sellerId, pkg1Barcode);
        } catch (err: any) {
            discardedRejected = true;
            discardedErrorMsg = err.message;
        }
        assert(discardedRejected === true, 'Scan-out of discarded original barcode rejected with error');
        assert(
            discardedErrorMsg.includes('DISCARDED') || discardedErrorMsg.includes('invalid'),
            `Rejection message clearly mentions DISCARDED: "${discardedErrorMsg}"`,
        );

        // TEST 6 & 7: Dispatch Replacement Package and Verify Sales Quantity Increases Exactly Once
        console.log('\n[Test 6 & 7] Dispatching replacement package via scan-out...');
        const dispatchRes = await packageService.scanOutPackage(sellerId, pkg2Barcode);
        assert(dispatchRes.success === true, 'Replacement package dispatched successfully');
        assert(dispatchRes.package.inventory_status === 'INVENTORY_OUT', 'Package inventory status transitioned to INVENTORY_OUT');

        // Check Inventory Report after dispatch
        const postDispatchReport = await reportsService.getInventoryReport(sellerId, { page: 1, limit: 1000 });
        const postDispatchEntry = postDispatchReport.data.find((i) => String(i.productId) === String(weightProduct.id));
        assert(
            Math.abs(postDispatchEntry!.salesQty - (baseSalesQty + pkg1Weight)) < 0.01,
            `CRITICAL: Sales Qty increased by package weight exactly once (+${pkg1Weight}kg: ${postDispatchEntry?.salesQty})`,
        );
        assert(
            Math.abs(postDispatchEntry!.remainingQty - baseRemainingQty) < 0.01,
            `CRITICAL: Remaining inventory accurately reduced after dispatch (${postDispatchEntry?.remainingQty})`,
        );

        // TEST 8: Scan the Same Barcode Again -> Verify Duplicate Sales Prevented
        console.log('\n[Test 8] Scanning already-dispatched barcode again...');
        let duplicateRejected = false;
        let duplicateMsg = '';
        try {
            await packageService.scanOutPackage(sellerId, pkg2Barcode);
        } catch (err: any) {
            duplicateRejected = true;
            duplicateMsg = err.message;
        }
        assert(duplicateRejected === true, 'Duplicate scan rejected with 400 error');
        assert(
            duplicateMsg.includes('ALREADY marked as INVENTORY OUT') || duplicateMsg.includes('Duplicate scan'),
            `Duplicate rejection message verified: "${duplicateMsg}"`,
        );

        // Verify Sales Qty did not increment again
        const postDupReport = await reportsService.getInventoryReport(sellerId, { page: 1, limit: 1000 });
        const postDupEntry = postDupReport.data.find((i) => String(i.productId) === String(weightProduct.id));
        assert(
            postDupEntry!.salesQty === postDispatchEntry!.salesQty,
            `CRITICAL: Sales Qty remained unchanged after duplicate scan (${postDupEntry?.salesQty})`,
        );

        // -------------------------------------------------------------
        // PART B: PIECE-BASED PRODUCT TEST CYCLE
        // -------------------------------------------------------------
        console.log('\n-------------------------------------------------------------');
        console.log('PART B: PIECE-BASED PRODUCT TEST CYCLE (Quantity: 1 PC)');
        console.log('-------------------------------------------------------------');

        const pieceBaseReport = await reportsService.getInventoryReport(sellerId, { page: 1, limit: 1000 });
        const pieceBaseEntry = pieceBaseReport.data.find((i) => String(i.productId) === String(pieceProduct.id));
        const pBasePurchase = pieceBaseEntry?.purchaseQty || 0;
        const pBaseSales = pieceBaseEntry?.salesQty || 0;

        // Register piece package
        console.log('\n[Piece Test] Registering piece-based package...');
        const pieceReg = await packageService.createPackage(sellerId, {
            productId: pieceProduct.id,
            netWeight: 1.25, // Weight of piece, but counted by piece
            weightUnit: 'kg',
            plantCode: 'AB',
            machineId: 'M01',
        });
        createdPackageIds.push(pieceReg.package.id);
        const piece1Serial = pieceReg.package.serial_number;
        const piece1Barcode = pieceReg.package.barcode_data;

        const piecePostRegReport = await reportsService.getInventoryReport(sellerId, { page: 1, limit: 1000 });
        const piecePostRegEntry = piecePostRegReport.data.find((i) => String(i.productId) === String(pieceProduct.id));
        assert(
            piecePostRegEntry!.purchaseQty === pBasePurchase + 1,
            `Piece product Purchase Qty incremented by exactly 1 unit (from ${pBasePurchase} to ${piecePostRegEntry?.purchaseQty})`,
        );

        // Discard and replace piece package
        console.log('[Piece Test] Discarding and replacing piece package label...');
        const pieceReplace = await packageService.discardAndReplacePackage(sellerId, {
            previousPackageId: pieceReg.package.id,
            productId: pieceProduct.id,
            netWeight: 1.25,
            weightUnit: 'kg',
            plantCode: 'AB',
            machineId: 'M01',
        });
        createdPackageIds.push(pieceReplace.package.id);
        const piece2Barcode = pieceReplace.package.barcode_data;

        // Verify count unchanged
        const piecePostRepReport = await reportsService.getInventoryReport(sellerId, { page: 1, limit: 1000 });
        const piecePostRepEntry = piecePostRepReport.data.find((i) => String(i.productId) === String(pieceProduct.id));
        assert(
            piecePostRepEntry!.purchaseQty === pBasePurchase + 1,
            `Piece product Purchase Qty strictly unchanged after label replacement (${piecePostRepEntry?.purchaseQty})`,
        );

        // Dispatch piece package
        console.log('[Piece Test] Dispatching piece package replacement...');
        const pieceDispatch = await packageService.scanOutPackage(sellerId, piece2Barcode);
        assert(pieceDispatch.success === true, 'Piece package dispatched successfully');

        const piecePostDispReport = await reportsService.getInventoryReport(sellerId, { page: 1, limit: 1000 });
        const piecePostDispEntry = piecePostDispReport.data.find((i) => String(i.productId) === String(pieceProduct.id));
        assert(
            piecePostDispEntry!.salesQty === pBaseSales + 1,
            `Piece product Sales Qty increased by exactly 1 unit (+1: ${piecePostDispEntry?.salesQty})`,
        );

        // -------------------------------------------------------------
        // PART C: LINEAGE AND INVENTORY STATUS CONTINUITY
        // -------------------------------------------------------------
        console.log('\n-------------------------------------------------------------');
        console.log('PART C: LINEAGE AND STATUS CONTINUITY ACROSS REPLACEMENT');
        console.log('-------------------------------------------------------------');

        // Check raw_payload lineage on replacement package
        const repPkgFromDb = await prisma.manufacturedPackage.findUnique({
            where: { id: replaceRes.package.id },
        });
        const lineage = JSON.parse(repPkgFromDb?.rawPayload || '{}');
        assert(
            lineage.replacesPackageId === reg1.package.id,
            `Lineage tracks replacesPackageId: ${lineage.replacesPackageId}`,
        );
        assert(
            lineage.replacesSerialNumber === pkg1Serial,
            `Lineage tracks replacesSerialNumber: ${lineage.replacesSerialNumber}`,
        );
        assert(
            lineage.rootSerialNumber === pkg1Serial,
            `Lineage tracks rootSerialNumber: ${lineage.rootSerialNumber}`,
        );

        console.log('\n========================================================================');
        console.log(`PHASE 2 TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
        console.log('========================================================================\n');

        if (failed > 0) {
            process.exit(1);
        }
    } catch (err) {
        console.error('Test execution failed with error:', err);
        process.exit(1);
    } finally {
        // Cleanup created test packages and product
        console.log('Cleaning up test data...');
        if (createdPackageIds.length > 0) {
            await prisma.labelReprintLog.deleteMany({
                where: { packageId: { in: createdPackageIds } },
            });
            await prisma.manufacturedPackage.deleteMany({
                where: { id: { in: createdPackageIds } },
            });
            console.log(`  ✓ Cleaned up ${createdPackageIds.length} test packages from database.`);
        }
        if (createdWeightProductId) {
            await prisma.product.delete({
                where: { id: createdWeightProductId },
            });
            console.log(`  ✓ Cleaned up temporary test weight product ID ${createdWeightProductId}.`);
        }
        await prisma.$disconnect();
    }
}

runPhase2TestSuite();
