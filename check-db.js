const db = require('./db');

const checkReports = async () => {
    try {
        const result = await db.query('SELECT * FROM reports;');
        console.table(result.rows); // console.table makes it look like a nice grid!
        process.exit(0);
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
};

checkReports();