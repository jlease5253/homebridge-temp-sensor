import {
  API,
  AccessoryConfig,
  AccessoryPlugin,
  CharacteristicValue,
  Logging,
  Service,
} from 'homebridge';
import axios from 'axios';
import { buildPollRequest, extractTemperature } from './temperature.js';
import { PLUGIN_NAME } from './settings.js';

export class TempSensorAccessory implements AccessoryPlugin {
  private readonly informationService: Service;
  private readonly service: Service;
  private currentTemperature = 0;
  private pollTimer?: ReturnType<typeof setInterval>;

  constructor(
    private readonly log: Logging,
    private readonly config: AccessoryConfig,
    private readonly api: API,
  ) {
    this.log.info(`Initializing accessory: ${this.config.name}`);

    this.informationService = new this.api.hap.Service.AccessoryInformation()
      .setCharacteristic(this.api.hap.Characteristic.Manufacturer, 'Mocreo')
      .setCharacteristic(this.api.hap.Characteristic.Model, 'Temperature Sensor')
      .setCharacteristic(
        this.api.hap.Characteristic.SerialNumber,
        String(this.config.nodeId ?? 'unknown'),
      )
      .setCharacteristic(this.api.hap.Characteristic.FirmwareRevision, '1.0.0');

    this.service = new this.api.hap.Service.TemperatureSensor(this.config.name);

    this.service.getCharacteristic(this.api.hap.Characteristic.CurrentTemperature)
      .onGet(this.handleCurrentTemperatureGet.bind(this));

    this.pollTemperature();
    this.pollTimer = setInterval(() => {
      this.pollTemperature();
    }, 5 * 60 * 1000);

    this.api.on('shutdown', () => {
      if (this.pollTimer) {
        clearInterval(this.pollTimer);
      }
    });
  }

  identify(): void {
    this.log.info(`${PLUGIN_NAME} identify: ${this.config.name}`);
  }

  handleCurrentTemperatureGet(): CharacteristicValue {
    return this.currentTemperature;
  }

  async pollTemperature(): Promise<void> {
    const apiUrl = typeof this.config.apiUrl === 'string' ? this.config.apiUrl : '';
    const token = typeof this.config.token === 'string' ? this.config.token : '';
    const nodeId = this.config.nodeId == null ? '' : String(this.config.nodeId);
    const limit = typeof this.config.limit === 'number' && Number.isFinite(this.config.limit)
      ? this.config.limit
      : 1;

    if (!apiUrl || !token) {
      this.log.error('Missing apiUrl or token; cannot poll temperature.');
      return;
    }

    const { url, params } = buildPollRequest(apiUrl, nodeId, limit);

    try {
      const response = await axios.get(url, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        params,
      });

      const temperature = extractTemperature(response.data);

      if (typeof temperature === 'number') {
        this.currentTemperature = temperature;
        this.service.updateCharacteristic(
          this.api.hap.Characteristic.CurrentTemperature,
          this.currentTemperature,
        );
        this.log.info(`Updated temperature: ${this.currentTemperature}°C`);
      } else {
        this.log.warn('Invalid temperature in response');
      }
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const status = error.response?.status ?? 'no status';
        this.log.error(`Failed to fetch temperature: ${error.message} (${status})`);
        return;
      }

      const message = error instanceof Error ? error.message : String(error);
      this.log.error(`Failed to fetch temperature: ${message}`);
    }
  }

  getServices(): Service[] {
    return [this.informationService, this.service];
  }
}
