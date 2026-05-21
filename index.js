require('dotenv').config();
const express = require('express');
const db = require('./db');

const multer = require('multer');
const { S3Client, PutObjectCommand } = require("@aws-sdk/client-s3");

// Set up S3 client
const s3Client = new S3Client({
    region: process.env.AWS_REGION,
    credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY
    }
});

// Set up Multer to store files in memory temporarily
const upload = multer({ storage: multer.memoryStorage() });

const app = express();
app.use(express.json());

// ==========================================
// 1. EMPLOYEE APIs
// ==========================================
app.post('/employees', async (req, res) => {
    try {
        const { name, email } = req.body;
        const newEmployee = await db.query(
            'INSERT INTO employees (name, email) VALUES ($1, $2) RETURNING *',
            [name, email]
        );
        res.status(201).json(newEmployee.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/employees', async (req, res) => {
    try {
        const allEmployees = await db.query('SELECT * FROM employees');
        res.json(allEmployees.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ==========================================
// 2. TEAM APIs
// ==========================================
app.post('/teams', async (req, res) => {
    try {
        const { team_name } = req.body;
        const newTeam = await db.query(
            'INSERT INTO teams (team_name) VALUES ($1) RETURNING *',
            [team_name]
        );
        res.status(201).json(newTeam.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ==========================================
// 3. JUNCTION API (Assign Employee to Team)
// ==========================================
app.post('/teams/:teamId/employees/:employeeId', async (req, res) => {
    try {
        const { teamId, employeeId } = req.params;
        const assignment = await db.query(
            'INSERT INTO employee_teams (team_id, employee_id) VALUES ($1, $2) RETURNING *',
            [teamId, employeeId]
        );
        res.status(201).json({ 
            message: "Employee assigned to team successfully!", 
            data: assignment.rows[0] 
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ==========================================
// 4. REPORT UPLOAD API
// ==========================================
app.post('/upload-report', upload.single('file'), async (req, res) => {
    try {
        const { teamId, employeeId } = req.body;
        const file = req.file;

        if (!file) {
            return res.status(400).json({ error: "Please upload a file" });
        }

        // Construct the strict S3 folder path required by the assignment
        const s3Key = `team-${teamId}/pending/${Date.now()}-${file.originalname}`;

        // Upload to S3
        const command = new PutObjectCommand({
            Bucket: process.env.AWS_BUCKET_NAME,
            Key: s3Key,
            Body: file.buffer,
            ContentType: file.mimetype
        });
        await s3Client.send(command);

        // Save metadata to PostgreSQL RDS
        const newReport = await db.query(
            `INSERT INTO reports 
            (team_id, uploaded_by, file_name, s3_key, status, uploaded_at) 
            VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP) 
            RETURNING *`,
            [teamId, employeeId, file.originalname, s3Key, 'pending']
        );

        res.status(201).json({
            message: "Report uploaded successfully!",
            report: newReport.rows[0]
        });

    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to upload report" });
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Server is connected to AWS and running on port ${PORT}`);
});