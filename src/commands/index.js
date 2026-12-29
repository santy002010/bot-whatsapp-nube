const { publicCommands } = require('./public');
const { adminCommands } = require('./admin');

function commandTables() {
    return {
        admin: adminCommands(),
        public: publicCommands()
    };
}

module.exports = { commandTables };
