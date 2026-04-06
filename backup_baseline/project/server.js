import cors from "cors";
import express from "express";

const app = express();
const port = 3000;

const vehicleState = {
  brakeOn: false,
  headlightOn: false,
};

app.use(cors());
app.use(express.json());

app.get("/toggle-brake", (_request, response) => {
  vehicleState.brakeOn = !vehicleState.brakeOn;
  response.json({ success: true, ...vehicleState });
});

app.get("/toggle-headlight", (_request, response) => {
  vehicleState.headlightOn = !vehicleState.headlightOn;
  response.json({ success: true, ...vehicleState });
});

app.get("/status", (_request, response) => {
  response.json({ success: true, ...vehicleState });
});

app.listen(port, () => {
  console.log(`Vehicle backend listening on http://localhost:${port}`);
});
