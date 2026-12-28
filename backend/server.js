const express = require("express");
const cors = require("cors");
require("dotenv").config();

const pool = require("./config/db");

const app = express();

app.use(cors());
app.use(express.json());


// HOME ROUTE
app.get("/", (req, res) => {
    res.json({
        message: "ST Scholarship Backend is running successfully!"
    });
});


const PORT = process.env.PORT || 5000;

const authRoutes = require("./routes/auth");
const applicationRoutes = require("./routes/applications");
const documentRoutes = require("./routes/documents");

app.use("/api/auth", authRoutes);
app.use("/api/applications", applicationRoutes);
app.use("/api/applications", documentRoutes);

app.listen(PORT, () => {

    console.log(`Server running on http://localhost:${PORT}`);

});