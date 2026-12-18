import { TempSensorAccessory } from './accessory.js';
import { PLUGIN_NAME } from './settings.js';
export default (api) => {
    api.registerAccessory(PLUGIN_NAME, 'TempSensor', TempSensorAccessory);
};
//# sourceMappingURL=index.js.map