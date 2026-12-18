import { API, AccessoryConfig, AccessoryPlugin, CharacteristicValue, Logging, Service } from 'homebridge';
export declare class TempSensorAccessory implements AccessoryPlugin {
    private readonly log;
    private readonly config;
    private readonly api;
    private readonly informationService;
    private readonly service;
    private readonly auth?;
    private readonly staticToken?;
    private currentTemperature;
    private pollTimer?;
    constructor(log: Logging, config: AccessoryConfig, api: API);
    identify(): void;
    handleCurrentTemperatureGet(): CharacteristicValue;
    pollTemperature(): Promise<void>;
    getServices(): Service[];
    private resolveToken;
    private fetchAndApply;
    private logPollError;
}
