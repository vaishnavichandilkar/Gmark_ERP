/**
 * Test Suite: Discard Last Label & Print New Feature Verification
 *
 * Verifies:
 * 1. Immediate discard of previous package label without confirmation popup
 * 2. Previous label status marked as DISCARDED in database without record deletion
 * 3. Generation of brand new unique package serial number
 * 4. Traditional horizontal Code 128 barcode format containing:
 *    - Complete product name
 *    - Actual package weight with unit
 *    - New unique serial number
 * 5. Replacement label PDF generation for immediate thermal printing
 * 6. Audit trail maintenance in label history with timestamps and user details
 * 7. Discarded barcode strictly blocked from valid inventory transactions (scanOutPackage rejects)
 * 8. New replacement barcode is valid for inventory transactions
 */

import { PrismaClient } from '@prisma/client';
import { LabelGeneratorService } from '../label-generator.service';
import { PackageService } from '../package.service';

const prisma = new PrismaClient();
const labelGeneratorService = new LabelGeneratorService();
const packageService = new PackageService(prisma as any, labelGeneratorService);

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

async function runDiscardAndReplaceTestSuite() {
    console.log('================================================================');
    console.log('Feature Test: Discard Last Label & Print New – Inventory Module');
    console.log('================================================================\n');

    try {
        // 1. Find active test product & seller
        const product = await prisma.product.findFirst({
            where: { is_deleted: false },
            include: { creator: true, uom: true },
        });

        if (!product) {
            throw new Error('No active product found in database for testing.');
        }

        const sellerId = product.created_by;
        console.log(`Test Context: Seller ID ${sellerId}, Product: "${product.product_name}" (ID ${product.id})\n`);

        // STEP 1: Create an initial package & label
        console.log('Step 1: Creating initial package & label...');
        const initialRes = await packageService.createPackage(sellerId, {
            productId: product.id,
            netWeight: 25.5,
            grossWeight: 26.0,
            tareWeight: 0.5,
            weightUnit: 'kg',
            plantCode: 'AB',
            machineId: 'M01',
            labelSize: '150x100',
        });

        assert(initialRes.success === true, 'Initial package registered successfully');
        const oldPkg = initialRes.package;
        const oldSerial = oldPkg.serial_number;
        const oldBarcodePayload = oldPkg.barcode_data;
        console.log(`  -> Initial Serial Number: ${oldSerial}`);
        console.log(`  -> Initial Barcode Payload: ${oldBarcodePayload}`);
        assert(oldPkg.label_status === 'CREATED', 'Initial package labelStatus is CREATED');
        assert(oldPkg.inventory_status === 'IN_STOCK', 'Initial package inventoryStatus is IN_STOCK');

        // STEP 2: Call discardAndReplacePackage (mimicking "Discard Last Label & Print New" button)
        console.log('\nStep 2: Invoking "Discard Last Label & Print New"...');
        const replaceRes = await packageService.discardAndReplacePackage(sellerId, {
            previousPackageId: oldPkg.id,
            productId: product.id,
            netWeight: 25.75, // Updated weight reading from scale
            weightUnit: 'kg',
            plantCode: 'AB',
            machineId: 'M01',
            labelSize: '150x100',
        });

        assert(replaceRes.success === true, 'discardAndReplacePackage succeeded');
        const newPkg = replaceRes.package;
        const newSerial = newPkg.serial_number;
        const newBarcodePayload = newPkg.barcode_data;
        console.log(`  -> New Replacement Serial Number: ${newSerial}`);
        console.log(`  -> New Replacement Barcode Payload: ${newBarcodePayload}`);

        // STEP 3: Verify previous package status in database
        console.log('\nStep 3: Verifying previous package record in database...');
        const previousFromDb = await prisma.manufacturedPackage.findUnique({
            where: { id: oldPkg.id },
            include: { reprintLogs: true },
        });

        assert(previousFromDb !== null, 'Previous package record NOT permanently deleted (retained in DB)');
        assert(previousFromDb.labelStatus === 'DISCARDED', 'Previous package labelStatus is marked as DISCARDED');
        assert(previousFromDb.inventoryStatus === 'CANCELLED', 'Previous package inventoryStatus is marked as CANCELLED');

        // STEP 4: Verify new package serial and uniqueness
        console.log('\nStep 4: Verifying new unique serial number...');
        assert(newSerial !== oldSerial, 'Replacement label received a brand new serial number');
        assert(newPkg.label_status === 'CREATED', 'New package labelStatus is CREATED');
        assert(newPkg.inventory_status === 'IN_STOCK', 'New package inventoryStatus is IN_STOCK');
        assert(typeof replaceRes.labelPdfBase64 === 'string' && replaceRes.labelPdfBase64.length > 500, 'New thermal PDF generated with base64 payload');

        // STEP 5: Verify barcode payload format (Code 128: Product Name | Weight with Unit | Serial Number)
        console.log('\nStep 5: Verifying horizontal Code 128 barcode contents...');
        const safeProd = product.product_name.replace(/\|/g, '\\|');
        assert(newBarcodePayload.includes(safeProd), 'Barcode payload contains complete product name');
        assert(newBarcodePayload.includes('25.75 kg') || newBarcodePayload.includes('25.75 KG'), 'Barcode payload contains actual package weight with unit');
        assert(newBarcodePayload.includes(newSerial), 'Barcode payload contains new unique package serial number');
        assert(!newBarcodePayload.includes('{') && !newBarcodePayload.includes('"qr"'), 'Barcode is strictly traditional horizontal Code 128 (no QR code)');

        // STEP 6: Verify audit trail in LabelReprintLog
        console.log('\nStep 6: Verifying audit trail in label history...');
        const oldLogs = previousFromDb.reprintLogs;
        assert(oldLogs.length >= 1, 'Previous package has audit log record in LabelReprintLog');
        assert(oldLogs.some((l) => l.reason.includes('DISCARDED') && l.reprintedBy === sellerId), 'Audit log contains DISCARDED reason and user details');

        const newFromDb = await prisma.manufacturedPackage.findUnique({
            where: { id: newPkg.id },
            include: { reprintLogs: true },
        });
        const newLogs = newFromDb.reprintLogs;
        assert(newLogs.length >= 1, 'New package has audit log record linking to replacement');
        assert(newLogs.some((l) => l.reason.includes('REPLACEMENT') && l.reprintedBy === sellerId), 'New package audit log references replacement of discarded label');

        // STEP 7: Verify discarded barcode CANNOT be used for valid inventory transactions
        console.log('\nStep 7: Verifying discarded barcode CANNOT be used for inventory transactions...');
        let discardedScanRejected = false;
        let rejectedReason = '';
        try {
            await packageService.scanOutPackage(sellerId, oldBarcodePayload);
        } catch (err: any) {
            discardedScanRejected = true;
            rejectedReason = err.message;
        }
        assert(discardedScanRejected === true, 'Scanning out DISCARDED barcode was rejected', rejectedReason);
        assert(rejectedReason.includes('DISCARDED') || rejectedReason.includes('invalid'), `Rejection message clearly states label is DISCARDED ("${rejectedReason}")`);

        // STEP 8: Verify replacement barcode CAN be dispatched
        console.log('\nStep 8: Verifying replacement barcode can be successfully dispatched...');
        const newScanResult = await packageService.scanOutPackage(sellerId, newBarcodePayload);
        assert(newScanResult.success === true, 'Replacement barcode successfully dispatched');
        assert(newScanResult.package.inventory_status === 'INVENTORY_OUT', 'New package inventory status transitioned to INVENTORY_OUT');

        // STEP 9: Clean up test packages
        console.log('\nStep 9: Cleaning up test data...');
        await prisma.labelReprintLog.deleteMany({
            where: { packageId: { in: [oldPkg.id, newPkg.id] } },
        });
        await prisma.manufacturedPackage.deleteMany({
            where: { id: { in: [oldPkg.id, newPkg.id] } },
        });
        console.log('  ✓ Test packages cleaned up successfully.');

        console.log('\n================================================================');
        console.log(`Test Results: ${passed} PASSED, ${failed} FAILED`);
        console.log('================================================================');
        if (failed > 0) process.exit(1);
    } catch (err) {
        console.error('Test execution failed:', err);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

runDiscardAndReplaceTestSuite();
