import * as THREE from 'three';
import {ILight} from "../interfaces/ILight";
import {Camera} from "../Camera";
import {IDirectionLightParams} from "../interfaces/IDirectionLightParams";

export class DirectionLight implements ILight {
    protected readonly d = 20.0;

    protected light: THREE.DirectionalLight;

    protected helper: THREE.DirectionalLightHelper;

    public get position(): THREE.Vector3 {
        return this.light.position;
    }

    constructor(params: IDirectionLightParams) {
        this.light = new THREE.DirectionalLight(params.color, params.intensity);

        this.light.position.set(0, 0, 1).multiplyScalar(30);

        this.light.castShadow = true;
        this.light.shadow.mapSize.width = params.mapSize;
        this.light.shadow.mapSize.height = params.mapSize;
        this.light.shadow.camera.left = -params.left;
        this.light.shadow.camera.right = params.right;
        this.light.shadow.camera.top = params.top;
        this.light.shadow.camera.bottom = -params.bottom;
        this.light.shadow.camera.near = 1.0;
        this.light.shadow.camera.far = 3500.0;
        this.light.shadow.bias = -0.00001;
        this.light.shadow.radius = 1.0;
        this.light.shadow.blurSamples = 4.0;
        this.light.shadow.autoUpdate = true;
        this.light.shadow.needsUpdate = true;

        this.helper = new THREE.DirectionalLightHelper(this.light, 10.0);
    }

    public getLight(): THREE.DirectionalLight {
        return this.light;
    }

    public getHelper(): THREE.DirectionalLightHelper {
        return this.helper;
    }

    public getTarget(): THREE.Object3D {
        return this.light.target;
    }

    public setPosition(x: number, y: number, z: number): void {
        this.light.position.set(x, y, z);
        this.light.target.position.set(x, y, z);
    }

    public setFromSphericalCoords(elevation: number, azimuth: number): void {
        const phi = THREE.MathUtils.degToRad(90 - elevation);
        const theta = THREE.MathUtils.degToRad(azimuth);

        this.light.position.setFromSphericalCoords(300, phi, theta);
    }

    public update(x: number, z: number): void {
        const shift = new THREE.Vector3(10, 10, 5);
        this.light.target.position.set(x, 0, z);
        // this.light.position.copy(this.light.target.position).add(shift); //TODO: Возможно использовать для движения солнца
    }
}
