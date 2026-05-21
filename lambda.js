const db = require('./db');
const { S3Client, GetObjectCommand, CopyObjectCommand, DeleteObjectCommand } = require("@aws-sdk/client-s3");

// We don't need access keys here! Lambda uses the IAM Role automatically.
const s3Client = new S3Client({ region: process.env.AWS_REGION }); 

exports.handler = async (event) => {
    try {
        console.log("Searching for pending reports in RDS...");
        const result = await db.query("SELECT * FROM reports WHERE status = 'pending'");
        const pendingReports = result.rows;

        if (pendingReports.length === 0) {
            console.log("No pending reports found.");
            return { statusCode: 200, body: "No reports to process." };
        }

        for (const report of pendingReports) {
            const oldKey = report.s3_key;
            const newKey = oldKey.replace('/pending/', '/processed/'); 
            
            // 1. Read File
            const getCommand = new GetObjectCommand({ Bucket: process.env.AWS_BUCKET_NAME, Key: oldKey });
            const s3Response = await s3Client.send(getCommand);
            const fileData = await s3Response.Body.transformToString();
            const lineCount = fileData.split('\n').length;
            console.log(`Read ${report.file_name}: ${lineCount} lines.`);

            // 2. Copy File
            const copyCommand = new CopyObjectCommand({
                Bucket: process.env.AWS_BUCKET_NAME,
                CopySource: `${process.env.AWS_BUCKET_NAME}/${oldKey}`,
                Key: newKey
            });
            await s3Client.send(copyCommand);

            // 3. Delete Old File
            const deleteCommand = new DeleteObjectCommand({ Bucket: process.env.AWS_BUCKET_NAME, Key: oldKey });
            await s3Client.send(deleteCommand);

            // 4. Update Database
            await db.query(
                `UPDATE reports SET status = 'processed', s3_key = $1, processed_at = CURRENT_TIMESTAMP WHERE id = $2`,
                [newKey, report.id]
            );
        }
        return { statusCode: 200, body: "Processing complete!" };

    } catch (err) {
        console.error("Error:", err);
        throw err;
    }
};