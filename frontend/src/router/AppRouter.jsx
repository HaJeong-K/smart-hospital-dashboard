import { Routes, Route } from "react-router-dom";

import MainLayout from "../components/layout/MainLayout/MainLayout";

import Dashboard from "../pages/Dashboard";
import HospitalManager from "../pages/HospitalManager";
import FloorEditor from "../pages/FloorEditor";
import RoomsManager from "../pages/RoomsManager";
import LogAnalysis from "../pages/LogAnalysis";
import SettingsPage from "../pages/SettingsPage";

function AppRouter() {

    return (

        <Routes>

            <Route element={<MainLayout />}>

                <Route
                    path="/"
                    element={<Dashboard />}
                />

                <Route
                    path="/rooms"
                    element={<RoomsManager />}
                />

                <Route
                    path="/logs"
                    element={<LogAnalysis />}
                />

                <Route
                    path="/settings"
                    element={<SettingsPage />}
                />

                <Route
                    path="/hospital"
                    element={<HospitalManager />}
                />

                <Route
                    path="/editor/:floorId"
                    element={<FloorEditor />}
                />

            </Route>

        </Routes>

    );

}

export default AppRouter;
