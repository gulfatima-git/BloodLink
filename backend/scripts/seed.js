const action = process.argv.includes('--reset') ? 'Seed reset' : 'Seeding';
console.error(`${action} requires the synthetic dataset and database models.`);
process.exitCode = 1;
