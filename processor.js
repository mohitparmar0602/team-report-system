require('dotenv').config();
const db = require('./db');
const { S3Client, GetObjectCommand, CopyObjectCommand, DeleteObjectCommand } = require("@aws-sdk/client-s3");

const s3Client = new S3Client({
    region: process.env.AWS_REGION,
    credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY
    }
});

const processReports = async () => {
    try {
        console.log("Searching for pending reports in RDS...");
        const result = await db.query("SELECT * FROM reports WHERE status = 'pending'");
        const pendingReports = result.rows;

        if (pendingReports.length === 0) {
            console.log("No pending reports found. Exiting.");
            process.exit(0);
        }

        console.log(`Found ${pendingReports.length} pending report(s). Starting processing...`);

        for (const report of pendingReports) {
            const oldKey = report.s3_key;
            // The assignment requires moving from /pending to /processed
            const newKey = oldKey.replace('/pending/', '/processed/'); 
            
            console.log(`\n--- Processing File: ${report.file_name} ---`);

            // 1. Fetch the file from S3 to count the lines
            const getCommand = new GetObjectCommand({
                Bucket: process.env.AWS_BUCKET_NAME,
                Key: oldKey
            });
            const s3Response = await s3Client.send(getCommand);
            const fileData = await s3Response.Body.transformToString();
            
            // Count the lines (splitting by newline character)
            const lineCount = fileData.split('\n').length;
            console.log(`Step 1: Read file. It contains ${lineCount} lines.`);

            // 2. Copy the file to the 'processed' folder in S3
            const copyCommand = new CopyObjectCommand({
                Bucket: process.env.AWS_BUCKET_NAME,
                CopySource: `${process.env.AWS_BUCKET_NAME}/${oldKey}`,
                Key: newKey
            });
            await s3Client.send(copyCommand);
            console.log(`Step 2: Copied file to ${newKey}`);

            // 3. Delete the original file from the 'pending' folder
            const deleteCommand = new DeleteObjectCommand({
                Bucket: process.env.AWS_BUCKET_NAME,
                Key: oldKey
            });
            await s3Client.send(deleteCommand);
            console.log(`Step 3: Deleted original file from pending folder.`);

            // 4. Update the database status to processed
            await db.query(
                `UPDATE reports 
                 SET status = 'processed', s3_key = $1, processed_at = CURRENT_TIMESTAMP 
                 WHERE id = $2`,
                [newKey, report.id]
            );
            console.log(`Step 4: Database updated successfully!`);
        }

        console.log("\nAll reports processed successfully!");
        process.exit(0);

    } catch (err) {
        console.error("Error during processing:", err);
        process.exit(1);
    }
};

processReports();