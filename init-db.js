const db = require('./db');

const createTables = async () => {
    const schema = `
        CREATE TABLE IF NOT EXISTS employees (
            id SERIAL PRIMARY KEY,
            name VARCHAR(100),
            email VARCHAR(150) UNIQUE
        );

        CREATE TABLE IF NOT EXISTS teams (
            id SERIAL PRIMARY KEY,
            team_name VARCHAR(100)
        );

        CREATE TABLE IF NOT EXISTS employee_teams (
            employee_id INT REFERENCES employees(id),
            team_id INT REFERENCES teams(id),
            assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (employee_id, team_id)
        );

        CREATE TABLE IF NOT EXISTS reports (
            id SERIAL PRIMARY KEY,
            team_id INT REFERENCES teams(id),
            uploaded_by INT REFERENCES employees(id),
            file_name VARCHAR(255),
            s3_key VARCHAR(500),
            status VARCHAR(50),
            uploaded_at TIMESTAMP,
            processed_at TIMESTAMP
        );
    `;

    try {
        console.log("Connecting to AWS RDS...");
        await db.query(schema);
        console.log("Success! All tables created in AWS RDS.");
        process.exit(0);
    } catch (err) {
        console.error("Error creating tables:", err.message);
        process.exit(1);
    }
};

createTables();