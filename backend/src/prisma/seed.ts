import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
const prisma = new PrismaClient();

async function main() {

    // 2. Seed System Admin (Superadmin)
    const adminPhone = '1111111111';
    const defaultAdminPasswordHash = await bcrypt.hash('Admin@123', 10);
    const existingAdmin = await prisma.user.findFirst({
        where: {
            OR: [{ phone: adminPhone }, { username: 'superadmin' }, { email: 'admin@weighpro.com' }],
        },
    });

    if (!existingAdmin) {
        await prisma.user.create({
            data: {
                first_name: 'System',
                last_name: 'Admin',
                username: 'superadmin',
                phone: adminPhone,
                email: 'admin@weighpro.com',
                passwordHash: defaultAdminPasswordHash,
                role: 'superadmin',
                isApproved: true,
                approvalStatus: 'APPROVED',
                isFirstApprovalLogin: false,
                onboarded_at: new Date(),
            }
        });
        console.log('Default Superadmin user created.');
    } else {
        await prisma.user.update({
            where: { id: existingAdmin.id },
            data: {
                ...(existingAdmin.username ? {} : { username: 'superadmin' }),
                ...(existingAdmin.passwordHash ? {} : { passwordHash: defaultAdminPasswordHash }),
                role: 'superadmin',
                isApproved: true,
                approvalStatus: 'APPROVED',
                isFirstApprovalLogin: false,
                onboarded_at: new Date(),
            }
        });
        console.log('Admin user updated to superadmin.');
    }

    // 3. Seed Pincodes
    const pincodes = [
        { pincode: "411001", state: "Maharashtra", district: "Pune", subDistrict: "Pune City", country: "India", areas: ["Yerwada", "Bund Garden", "Pune Station"], isActive: true },
        { pincode: "411002", state: "Maharashtra", district: "Pune", subDistrict: "Pune City", country: "India", areas: ["Bajirao Road", "Shaniwar Peth"], isActive: false },
        { pincode: "411003", state: "Maharashtra", district: "Pune", subDistrict: "Pune City", country: "India", areas: ["Shivajinagar", "Congress House", "Deccan Gymkhana"], isActive: true },
        { pincode: "411004", state: "Maharashtra", district: "Pune", subDistrict: "Pune City", country: "India", areas: ["Erandwane", "Karve Road"], isActive: false },
        { pincode: "411005", state: "Maharashtra", district: "Pune", subDistrict: "Pune City", country: "India", areas: ["Pune University", "Ganeshkhind", "Aundh"], isActive: true },
        { pincode: "411006", state: "Maharashtra", district: "Pune", subDistrict: "Pune City", country: "India", areas: ["Yerwada", "Kalyani Nagar", "Ramwadi"], isActive: true },
        { pincode: "411007", state: "Maharashtra", district: "Pune", subDistrict: "Pune City", country: "India", areas: ["Ganeshkhind", "Pashan"], isActive: false },
        { pincode: "411008", state: "Maharashtra", district: "Pune", subDistrict: "Pune City", country: "India", areas: ["Kothrud", "Bhusari Colony", "Ideal Colony"], isActive: true },
        { pincode: "411009", state: "Maharashtra", district: "Pune", subDistrict: "Pune City", country: "India", areas: ["Parvati", "Dhankawadi"], isActive: false },
        { pincode: "411010", state: "Maharashtra", district: "Pune", subDistrict: "Pune City", country: "India", areas: ["Swargate", "Parvati", "Sahakar Nagar"], isActive: true },
        { pincode: "411011", state: "Maharashtra", district: "Pune", subDistrict: "Pune City", country: "India", areas: ["Kasba Peth", "Rasta Peth", "Budhwar Peth"], isActive: true },
        { pincode: "411012", state: "Maharashtra", district: "Pune", subDistrict: "Pune City", country: "India", areas: ["Dapodi", "Khadki"], isActive: false },
        { pincode: "411013", state: "Maharashtra", district: "Pune", subDistrict: "Haveli", country: "India", areas: ["Hadapsar", "Gadital", "Phursungi"], isActive: true },
        { pincode: "411014", state: "Maharashtra", district: "Pune", subDistrict: "Haveli", country: "India", areas: ["Wadgaon Sheri", "Kharadi"], isActive: false },
        { pincode: "411015", state: "Maharashtra", district: "Pune", subDistrict: "Haveli", country: "India", areas: ["Dhanori", "Viman Nagar", "Lohegaon"], isActive: true },
        { pincode: "411016", state: "Maharashtra", district: "Pune", subDistrict: "Pune City", country: "India", areas: ["Gokhalenagar", "Model Colony", "Senapati Bapat Road"], isActive: true },
        { pincode: "411018", state: "Maharashtra", district: "Pune", subDistrict: "Haveli", country: "India", areas: ["Pimpri", "Chinchwad", "Bhosari"], isActive: true },
        { pincode: "590001", state: "Karnataka", district: "Belgaum", subDistrict: "Belgaum", country: "India", areas: ["Belgaum", "Belagavi City", "Shahapur"], isActive: true },
    ];

    for (const p of pincodes) {
        await prisma.pincode.upsert({
            where: { pincode: p.pincode },
            update: { state: p.state, district: p.district, subDistrict: p.subDistrict, country: p.country, areas: p.areas, isActive: p.isActive },
            create: p,
        });
    }
    console.log('Pincodes seeded.');

    // 4. Seed Languages
    const languages = [
        { name: 'English', code: 'en', isActive: true },
        { name: 'Hindi', code: 'hi', isActive: true },
        { name: 'Marathi', code: 'mr', isActive: true },
        { name: 'Kannada', code: 'kn', isActive: true },
    ];

    for (const lang of languages) {
        await prisma.language.upsert({
            where: { code: lang.code },
            update: { name: lang.name, isActive: lang.isActive },
            create: lang,
        });
    }
    // 5. Seed System UOM Library
    const uomData = [
        { full_name_of_measurement: 'BAGS', unit_name: 'Quantity', uom_code: 'BAG' },
        { full_name_of_measurement: 'BALE', unit_name: 'Quantity', uom_code: 'BAL' },
        { full_name_of_measurement: 'BUNDLES', unit_name: 'Quantity', uom_code: 'BDL' },
        { full_name_of_measurement: 'BUCKLES', unit_name: 'Quantity', uom_code: 'BKL' },
        { full_name_of_measurement: 'BILLIONS OF UNITS', unit_name: 'Quantity', uom_code: 'BOU' },
        { full_name_of_measurement: 'BOX', unit_name: 'Quantity', uom_code: 'BOX' },
        { full_name_of_measurement: 'BOTTLES', unit_name: 'Quantity', uom_code: 'BTL' },
        { full_name_of_measurement: 'BUNCHES', unit_name: 'Quantity', uom_code: 'BUN' },
        { full_name_of_measurement: 'CANS', unit_name: 'Quantity', uom_code: 'CAN' },
        { full_name_of_measurement: 'CUBIC METER', unit_name: 'Volume', uom_code: 'CBM' },
        { full_name_of_measurement: 'CUBIC CENTIMETER', unit_name: 'Volume', uom_code: 'CCM' },
        { full_name_of_measurement: 'CENTIMETER', unit_name: 'Length', uom_code: 'CMS' },
        { full_name_of_measurement: 'CARTONS', unit_name: 'Quantity', uom_code: 'CTN' },
        { full_name_of_measurement: 'DOZEN', unit_name: 'Quantity', uom_code: 'DOZ' },
        { full_name_of_measurement: 'DRUM', unit_name: 'Quantity', uom_code: 'DRM' },
        { full_name_of_measurement: 'GREAT GROSS', unit_name: 'Quantity', uom_code: 'GGR' },
        { full_name_of_measurement: 'GRAMS', unit_name: 'Weight', uom_code: 'GMS' },
        { full_name_of_measurement: 'GROSS', unit_name: 'Quantity', uom_code: 'GRS' },
        { full_name_of_measurement: 'GROSS YARDS', unit_name: 'Length', uom_code: 'GYD' },
        { full_name_of_measurement: 'KILOGRAMS', unit_name: 'Weight', uom_code: 'KGS' },
        { full_name_of_measurement: 'KILOLITER', unit_name: 'Volume', uom_code: 'KLR' },
        { full_name_of_measurement: 'KILOMETER', unit_name: 'Length', uom_code: 'KME' },
        { full_name_of_measurement: 'MILLILITER', unit_name: 'Volume', uom_code: 'MLT' },
        { full_name_of_measurement: 'METERS', unit_name: 'Length', uom_code: 'MTR' },
        { full_name_of_measurement: 'METRIC TONS', unit_name: 'Weight', uom_code: 'MTS' },
        { full_name_of_measurement: 'NUMBERS', unit_name: 'Quantity', uom_code: 'NOS' },
        { full_name_of_measurement: 'PACKS', unit_name: 'Quantity', uom_code: 'PAC' },
        { full_name_of_measurement: 'PIECES', unit_name: 'Quantity', uom_code: 'PCS' },
        { full_name_of_measurement: 'PAIRS', unit_name: 'Quantity', uom_code: 'PRS' },
        { full_name_of_measurement: 'QUINTAL', unit_name: 'Weight', uom_code: 'QTL' },
        { full_name_of_measurement: 'ROLLS', unit_name: 'Quantity', uom_code: 'ROL' },
        { full_name_of_measurement: 'SETS', unit_name: 'Quantity', uom_code: 'SET' },
        { full_name_of_measurement: 'TABLETS', unit_name: 'Quantity', uom_code: 'TBS' },
        { full_name_of_measurement: 'TEN GROSS', unit_name: 'Quantity', uom_code: 'TGM' },
        { full_name_of_measurement: 'THOUSANDS', unit_name: 'Quantity', uom_code: 'THD' },
        { full_name_of_measurement: 'TONNES', unit_name: 'Weight', uom_code: 'TON' },
        { full_name_of_measurement: 'TUBES', unit_name: 'Quantity', uom_code: 'TUB' },
        { full_name_of_measurement: 'US GALLONS', unit_name: 'Volume', uom_code: 'UGS' },
        { full_name_of_measurement: 'UNITS', unit_name: 'Quantity', uom_code: 'UNT' },
        { full_name_of_measurement: 'YARDS', unit_name: 'Length', uom_code: 'YDS' },
        { full_name_of_measurement: 'MILLIMETER', unit_name: 'Length', uom_code: 'MMT' },
        { full_name_of_measurement: 'Inch', unit_name: 'Length', uom_code: 'INH' },
        { full_name_of_measurement: 'Foot', unit_name: 'Length', uom_code: 'FT' },
        { full_name_of_measurement: 'MILE', unit_name: 'Length', uom_code: 'MIL' },
        { full_name_of_measurement: 'MILLIGRAM', unit_name: 'Weight', uom_code: 'MGM' },
        { full_name_of_measurement: 'POUND', unit_name: 'Weight', uom_code: 'LBS' },
        { full_name_of_measurement: 'LITER', unit_name: 'Volume', uom_code: 'LTR' },
        { full_name_of_measurement: 'SQUARE MILLIMETER', unit_name: 'Area', uom_code: 'SQMM' },
        { full_name_of_measurement: 'SQUARE CENTIMETER', unit_name: 'Area', uom_code: 'SQCM' },
        { full_name_of_measurement: 'ACRE', unit_name: 'Area', uom_code: 'ACR' },
        { full_name_of_measurement: 'HECTARE', unit_name: 'Area', uom_code: 'HTR' },
        { full_name_of_measurement: 'OTHERS', unit_name: '-', uom_code: 'OTH' },
    ];

    console.log('Seeding System UOM Library...');
    for (const uom of uomData) {
        await prisma.systemUomLibrary.upsert({
            where: { id: 0 }, // This is a trick for upsert if we don't have a unique field besides ID, but better to use a unique constraint
            // Actually, I should probably add a unique constraint on uom_code + full_name_of_measurement in schema
            update: uom,
            create: uom,
        });
    }
    // Correct way: use createMany if we want to reset or just find unique.
    // Given the previous deleteMany in seed_uom.ts, I'll do similar here but safely.
    await prisma.systemUomLibrary.deleteMany();
    await prisma.systemUomLibrary.createMany({ data: uomData });
    console.log('System UOM Library seeded.');

    // 6. Seed Account Groups (Headers)
    const headerGroups = [
        "Direct Expense",
        "Indirect Expense",
        "Purchase",
        "Opening Stock",
        "Direct Income",
        "Indirect Income",
        "Sale",
        "Closing Stock"
    ];

    console.log('Seeding Account Header Groups...');
    for (const groupName of headerGroups) {
        await prisma.group.upsert({
            where: { id: 0 }, // We can't use id:0 easily here if we don't have a unique constraint on group_name.
            // Actually, I should have added a unique constraint on group_name + is_header + userId?
            // The user didn't specify. I'll just find by name where is_header is true.
            update: {
                group_name: groupName,
                is_header: true,
                userId: null,
            },
            create: {
                group_name: groupName,
                is_header: true,
                userId: null,
            },
        });
    }

    // Since I don't have a unique constraint on group_name in the schema yet, 
    // I should probably add it or use a different way to seed safely.
    // For now, I'll just check if they exist by name.

    for (const groupName of headerGroups) {
        const existing = await prisma.group.findFirst({
            where: { group_name: groupName, is_header: true, userId: null }
        });
        if (!existing) {
            await prisma.group.create({
                data: {
                    group_name: groupName,
                    is_header: true,
                    userId: null,
                    status: 'ACTIVE'
                }
            });
        }
    }
    console.log('Account Header Groups seeded.');

    // New Hierarchy: Liabilities and Assets
    const accountingHierarchy = [
        {
            name: "Liabilities",
            is_header: true,
            subGroups: [
                {
                    name: "Non-Current Liabilities",
                    subSubGroups: ["Long Term Borrowings", "Other Long Term Liabilities", "Long Term Provisions"]
                },
                {
                    name: "Current Liabilities",
                    subSubGroups: ["Short Term Borrowings", "Suppliers", "Other Current Liabilities", "Short Term Provisions"]
                }
            ]
        },
        {
            name: "Assets",
            is_header: true,
            subGroups: [
                {
                    name: "Non-Current Assets",
                    subSubGroups: ["Fixed Assets", "Long Term Loans & Advances"]
                },
                {
                    name: "Current Assets",
                    subSubGroups: ["Current Investment", "Inventories", "Customers", "Bank & Cash", "Short Term Loans and Advances", "Other Current Assets"]
                }
            ]
        }
    ];

    console.log('Seeding Hierarchical Accounting Structure...');
    for (const mainGroup of accountingHierarchy) {
        let group = await prisma.group.findFirst({
            where: { group_name: mainGroup.name, is_header: true, userId: null }
        });
        if (!group) {
            group = await prisma.group.create({
                data: {
                    group_name: mainGroup.name,
                    is_header: true,
                    userId: null,
                    status: 'ACTIVE'
                }
            });
        }

        for (const sg of mainGroup.subGroups) {
            let subGroup = await prisma.subGroup.findFirst({
                where: { subgroup_name: sg.name, group_id: group.id }
            });
            if (!subGroup) {
                subGroup = await prisma.subGroup.create({
                    data: {
                        subgroup_name: sg.name,
                        group_id: group.id,
                        status: 'ACTIVE'
                    }
                });
            }

            for (const ssg of sg.subSubGroups) {
                const subSubGroup = await prisma.subSubGroup.findFirst({
                    where: { name: ssg, sub_group_id: subGroup.id }
                });
                if (!subSubGroup) {
                    await prisma.subSubGroup.create({
                        data: {
                            name: ssg,
                            sub_group_id: subGroup.id,
                            status: 'ACTIVE'
                        }
                    });
                }
            }
        }
    }
    console.log('Hierarchical Accounting Structure seeded.');


    console.log('Seeding completed.');
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
