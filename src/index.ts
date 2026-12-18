import { API } from 'homebridge';
import { TempSensorAccessory } from './accessory.js';
import { PLUGIN_NAME } from './settings.js';

export default (api: API): void => {
  api.registerAccessory(PLUGIN_NAME, 'TempSensor', TempSensorAccessory);
};
