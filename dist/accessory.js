import axios from 'axios';
import { authBaseFromApiUrl, MocreoAuth } from './auth.js';
import { buildPollRequest, extractTemperature } from './temperature.js';
import { PLUGIN_NAME } from './settings.js';
export class TempSensorAccessory {
    log;
    config;
    api;
    informationService;
    service;
    auth;
    staticToken;
    currentTemperature = 0;
    pollTimer;
    constructor(log, config, api) {
        this.log = log;
        this.config = config;
        this.api = api;
        this.log.info(`Initializing accessory: ${this.config.name}`);
        const username = typeof this.config.username === 'string' ? this.config.username : '';
        const password = typeof this.config.password === 'string' ? this.config.password : '';
        const apiUrl = typeof this.config.apiUrl === 'string' ? this.config.apiUrl : '';
        const token = typeof this.config.token === 'string' ? this.config.token : '';
        if (username && password) {
            this.auth = new MocreoAuth(this.log, this.api.user.storagePath(), username, password, authBaseFromApiUrl(apiUrl));
        }
        else if (token) {
            this.staticToken = token;
            this.log.warn('No Mocreo username/password configured; the access token will not refresh itself.');
        }
        this.informationService = new this.api.hap.Service.AccessoryInformation()
            .setCharacteristic(this.api.hap.Characteristic.Manufacturer, 'Mocreo')
            .setCharacteristic(this.api.hap.Characteristic.Model, 'Temperature Sensor')
            .setCharacteristic(this.api.hap.Characteristic.SerialNumber, String(this.config.nodeId ?? 'unknown'))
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
    identify() {
        this.log.info(`${PLUGIN_NAME} identify: ${this.config.name}`);
    }
    handleCurrentTemperatureGet() {
        return this.currentTemperature;
    }
    async pollTemperature() {
        const apiUrl = typeof this.config.apiUrl === 'string' ? this.config.apiUrl : '';
        const nodeId = this.config.nodeId == null ? '' : String(this.config.nodeId);
        const limit = typeof this.config.limit === 'number' && Number.isFinite(this.config.limit)
            ? this.config.limit
            : 1;
        if (!apiUrl) {
            this.log.error('Missing apiUrl; cannot poll temperature.');
            return;
        }
        const token = await this.resolveToken();
        if (!token) {
            this.log.error('No Mocreo access token; cannot poll temperature.');
            return;
        }
        const { url, params } = buildPollRequest(apiUrl, nodeId, limit);
        try {
            await this.fetchAndApply(url, params, token);
        }
        catch (error) {
            if (axios.isAxiosError(error) && error.response?.status === 401 && this.auth) {
                const retried = await this.auth.invalidateAndRefresh();
                if (retried) {
                    try {
                        await this.fetchAndApply(url, params, retried);
                        return;
                    }
                    catch (retryError) {
                        this.logPollError(retryError);
                        return;
                    }
                }
            }
            this.logPollError(error);
        }
    }
    getServices() {
        return [this.informationService, this.service];
    }
    async resolveToken() {
        if (this.auth) {
            return this.auth.getAccessToken();
        }
        return this.staticToken;
    }
    async fetchAndApply(url, params, token) {
        const response = await axios.get(url, {
            headers: {
                Authorization: `Bearer ${token}`,
            },
            params,
            timeout: 15_000,
        });
        const temperature = extractTemperature(response.data);
        if (typeof temperature === 'number') {
            this.currentTemperature = temperature;
            this.service.updateCharacteristic(this.api.hap.Characteristic.CurrentTemperature, this.currentTemperature);
            this.log.info(`Updated temperature: ${this.currentTemperature}°C`);
            return;
        }
        this.log.warn('Invalid temperature in response');
    }
    logPollError(error) {
        if (axios.isAxiosError(error)) {
            const status = error.response?.status ?? 'no status';
            this.log.error(`Failed to fetch temperature: ${error.message} (${status})`);
            return;
        }
        const message = error instanceof Error ? error.message : String(error);
        this.log.error(`Failed to fetch temperature: ${message}`);
    }
}
//# sourceMappingURL=accessory.js.map