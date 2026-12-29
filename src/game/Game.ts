import * as THREE from 'three';
import {Scene} from "./Scene";
import {Camera} from "./Camera";
import {Renderer} from "./Renderer";
import {DirectionLight} from "./light/DirectionLight";
import {AmbientLight} from "./light/AmbientLight";
import {HemisphereLight} from "./light/HemisphereLight";
import {Loader} from "./utils/Loader";
import {Sky} from "./models/Sky";
import {DebugController} from "./debug/DebugController";
import {ICarModel} from "./interfaces/ICarModel";
import {PlayerController} from "./controllers/PlayerController";
import {Cars} from "./consts/cars";
import {Rx7} from "./models/Rx7";
import {Savana} from "./models/Savana";
import {SilviaS13} from "./models/SilviaS13";
import {AmmoPhysics} from "./physics/AmmoPhysics";
import {Box} from "./models/Box";
import {PointLight} from "./light/PointLight";
import {Texture} from "./utils/Texture";
import {DISABLE_DEACTIVATION, ISLAND_SLEEPING} from "./consts/physics";
import {ReflectionCamera} from "./reflection/ReflectionCamera";
import {Buildings} from "./consts/buildings";
import {Clouds} from "./models/Clouds";
import {Sun} from "./models/Sun";
import {CSM} from 'three/examples/jsm/csm/CSM';
import { CSMHelper } from 'three/examples/jsm/csm/CSMHelper';
import Building from "./models/Building";
import { IModel } from "./interfaces/IModel";
import { Evo6 } from "./models/Evo6";
import Road from './models/Road';

export class Game {
    public clock: THREE.Clock;

    public scene: Scene;

    public camera: Camera;

    public renderer: Renderer;

    // public sun: DirectionLight;

    public aLight: AmbientLight;

    public hLight: HemisphereLight;

    public pLight: PointLight;

    public sun: Sun;

    public sky: Sky;

    public clouds: Clouds;

    public physics: AmmoPhysics;

    public reflectionCamera: ReflectionCamera;

    private readonly ZERO_QUATERNION: THREE.Quaternion = new THREE.Quaternion(0, 0, 0, 1);

    private models: Record<string, ICarModel> = {};

    private buildings: Map<string, IModel> = new Map();

    private debugController: DebugController;

    private playerController: PlayerController;

    private textures: { cube: THREE.CubeTexture, cloud: THREE.Texture } = {
        cube: new THREE.CubeTexture(),
        cloud: new THREE.Texture(),
    };

    private modelTextures: Map<string, THREE.Texture> = new Map<string, THREE.Texture>();

    private csm: CSM;

    private road: IModel;

    constructor() {
        this.scene = new Scene();
        this.camera = new Camera();
        this.renderer = new Renderer();
        this.sun = new Sun();
        this.aLight = new AmbientLight();
        this.hLight = new HemisphereLight();
        this.pLight = new PointLight();
        this.sky = new Sky();
        this.clouds = new Clouds();
        this.reflectionCamera = new ReflectionCamera();

        this.physics = new AmmoPhysics(new Worker('physics.worker.js'));

        this.debugController = new DebugController();
    }

    private bind(): void {
        window.addEventListener('resize', () => {
            this.camera.aspect(window.innerWidth / window.innerHeight);
            this.renderer.setSize(window.innerWidth, window.innerHeight);
        });
    }

    private async loadData(): Promise<void> {
        for (const car in Cars) {
            this.models[car] = {
                body: await Loader.loadModel(`${Cars[car]}/body.glb`),
                wheels: {
                    fl: await Loader.loadModel(`${Cars[car]}/wheel_f_l.glb`),
                    fr: await Loader.loadModel(`${Cars[car]}/wheel_f_r.glb`),
                    bl: await Loader.loadModel(`${Cars[car]}/wheel_b_l.glb`),
                    br: await Loader.loadModel(`${Cars[car]}/wheel_b_r.glb`)
                }
            };
        }

        for (const building in Buildings) {
            this.buildings.set(building, {
                body: await Loader.loadModel(`${Buildings[building].path}`),
            });
        }

        this.road = {
            body: await Loader.loadModel('/assets/road.glb'),
        };

        this.textures.cube = await Texture.loadCube([
            'assets/px.png', 'assets/nx.png',
            'assets/px.png', 'assets/ny.png',
            'assets/pz.png', 'assets/nz.png',
        ]);

        this.textures.cloud = await Texture.load('assets/cloud.png');

        for (let i = 1; i <= 96; i++) {
            this.modelTextures.set(`Image_${i}`, await Texture.load(`assets/textures/Image_${i}.jpg`));
        }

        // this.modelTextures.set('clouds_top', await Texture.load('assets/clouds_top.ktx2'));
        this.modelTextures.set('clouds_top', await Texture.load('assets/clouds_top-highq.ktx2'));
    }

    private createTestMap(): void {
        [
            // [14.0, 10.0, -4.0, 0.0, 0.0, 0.0, 1.0, 9.0, 20.0, 55.0, 0.0, 0.0],
            // [31.0, 10.0, 19.0, 0.0, 0.0, 0.0, 1.0, 25.0, 20.0, 9.0, 0.0, 0.0],
            // [-14.0, 9.0, 0.0, 0.0, 0.0, 0.0, 1.0, 9.0, 18.0, 39.0, 0.0, 0.0],
            // [14.6, 10.0, 68.5, 0.0, 0.0, 0.0, 1.0, 9.0, 20.0, 40.0, 0.0, 0.0],
            // [26.0, 10.0, 44.6, 0.0, 0.0, 0.0, 1.0, 32.0, 20.0, 9.0, 0.0, 0.0],
            // [59.0, 6.0, 77.0, 0.0, 0.0, 0.0, 1.0, 9.0, 12.0, 38.0, 0.0, 0.0],
        ].forEach((box: number[]) => {
            new Box(this.scene, this.physics,
                new THREE.Vector3(box[0], box[1], box[2]),
                new THREE.Quaternion(box[3], box[4], box[5], box[6]),
                box[7], box[8], box[9], box[10], box[11]);
        });

        this.buildings.forEach((building, key) => {
            new Building(this.scene, building, Buildings[key].dimensions, this.modelTextures);
        });
    }

    private cubeRenderTarget: THREE.WebGLCubeRenderTarget;

    private cubeCamera: THREE.CubeCamera;

    public async run(): Promise<void> {
        return this.physics.init().then(async () => {
            await this.loadData();

            this.camera.setPosition(-4.84, 4.39, -35.11);
            this.hLight.setPosition(0, 50, 0);
            this.sun.init(this.scene);
            this.scene.addLight(this.hLight);
            this.scene.addObject(this.hLight.getHelper());

            this.sky.setScalar(2000);
            this.scene.addObject(this.sky.getMesh());

            //Графика
            this.renderer.setupPostprocessing(this.scene, this.camera, this.sky);
            this.renderer.setSize(window.innerWidth, window.innerHeight);
            this.renderer.setPixelRation(1);
            this.renderer.enableShadowMap(true);

            // this.sun.setFromSphericalCoords(45.0, 180);
            // this.scene.addLight(this.sun);
            // this.scene.addObject(this.sun.getTarget());
            // this.scene.addObject(this.sun.getHelper());

            this.clouds.init(this.textures.cloud);
            this.scene.addObject(this.clouds.mesh);

            // this.csm = new CSM({
            //     maxFar: 3500.0,
            //     cascades: 4,
            //     mode: 'practical',
            //     parent: this.scene.getScene(),
            //     shadowMapSize: 2048,
            //     lightDirection: new THREE.Vector3(-1, -1, -1).normalize(),
            //     camera: this.camera.getCamera()
            // } as any);

            // const csmHelper = new CSMHelper(this.csm);
            // csmHelper.visible = false;
            // this.scene.addObject(csmHelper);

            //Статические объекты
            new Box(this.scene, this.physics, new THREE.Vector3(0.0, 0.0, 0.0), this.ZERO_QUATERNION, 128, 1, 128, 0, 2);
            new Box(this.scene, this.physics, new THREE.Vector3(0.0, 0.0, 128.0), this.ZERO_QUATERNION, 128, 1, 128, 0, 2);
            new Box(this.scene, this.physics, new THREE.Vector3(0.0, 0.0, 256.0), this.ZERO_QUATERNION, 128, 1, 128, 0, 2);
            new Box(this.scene, this.physics, new THREE.Vector3(0.0, 0.0, 384.0), this.ZERO_QUATERNION, 128, 1, 128, 0, 2);
            new Box(this.scene, this.physics, new THREE.Vector3(0.0, 0.0, 512.0), this.ZERO_QUATERNION, 128, 1, 128, 0, 2);

            new Box(this.scene, this.physics, new THREE.Vector3(64.0, 1.5, 0.0), this.ZERO_QUATERNION, 1, 3, 128, 0);
            new Box(this.scene, this.physics, new THREE.Vector3(64.0, 1.5, 128.0), this.ZERO_QUATERNION, 1, 3, 128, 0);
            new Box(this.scene, this.physics, new THREE.Vector3(64.0, 1.5, 256.0), this.ZERO_QUATERNION, 1, 3, 128, 0);
            new Box(this.scene, this.physics, new THREE.Vector3(64.0, 1.5, 384.0), this.ZERO_QUATERNION, 1, 3, 128, 0);
            new Box(this.scene, this.physics, new THREE.Vector3(64.0, 1.5, 512.0), this.ZERO_QUATERNION, 1, 3, 128, 0);

            new Box(this.scene, this.physics, new THREE.Vector3(-64.0, 1.5, 0.0), this.ZERO_QUATERNION, 1, 3, 128, 0);
            new Box(this.scene, this.physics, new THREE.Vector3(-64.0, 1.5, 128.0), this.ZERO_QUATERNION, 1, 3, 128, 0);
            new Box(this.scene, this.physics, new THREE.Vector3(-64.0, 1.5, 256.0), this.ZERO_QUATERNION, 1, 3, 128, 0);
            new Box(this.scene, this.physics, new THREE.Vector3(-64.0, 1.5, 384.0), this.ZERO_QUATERNION, 1, 3, 128, 0);
            new Box(this.scene, this.physics, new THREE.Vector3(-64.0, 1.5, 512.0), this.ZERO_QUATERNION, 1, 3, 128, 0);

            new Box(this.scene, this.physics, new THREE.Vector3(0.0, 1.5, -64.0), this.ZERO_QUATERNION, 128, 3, 1, 0);
            new Box(this.scene, this.physics, new THREE.Vector3(0.0, 1.5, 576.0), this.ZERO_QUATERNION, 128, 3, 1, 0);

            const quaternion = new THREE.Quaternion(0, 0, 0, 1);
            quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 18);
            new Box(this.scene, this.physics, new THREE.Vector3(0, -1.5, 0), quaternion, 8, 4, 10, 0);

            // //Динамические обхекты
            const size = .75;
            const nw = 8;
            const nh = 6;
            for (let j = 0; j < nw; j++) {
                for (let i = 0; i < nh; i++) {
                    new Box(
                        this.scene,
                        this.physics,
                        new THREE.Vector3(size * j - (size * (nw - 1)) / 2, size * i, 10),
                        this.ZERO_QUATERNION, size, size, size, 100, 1, DISABLE_DEACTIVATION);
                }
            }

            new Box(
                this.scene,
                this.physics,
                new THREE.Vector3(0.0, 3.0, -18.0),
                this.ZERO_QUATERNION, 0.1, 5.0, 0.1, 300, 1, ISLAND_SLEEPING);

            this.createTestMap();

            //Дорога   
            const road = new Road(this.scene, this.physics, this.road);

            //Машины
            const rx7 = new Rx7(this.scene, this.camera, this.physics, new THREE.Vector3(2, 1, -20));

            rx7.init(this.models['rx_7'], this.textures.cube);

            const savana = new Savana(this.scene, this.camera, this.physics, new THREE.Vector3(3, 1, -20));

            savana.init(this.models['savana'], this.textures.cube);

            const s13 = new SilviaS13(this.scene, this.camera, this.physics, new THREE.Vector3(1, 1, -20));

            s13.init(this.models['silvia_s13'], this.textures.cube);

            const evo6 = new Evo6(this.scene, this.camera, this.physics, new THREE.Vector3(0, 1, -20));

            // // Создаём один раз
            // this.cubeRenderTarget = new THREE.WebGLCubeRenderTarget(128, {
            // // 128px хватает — это же blurry env reflection, не зеркало
            //     generateMipmaps: true,
            //     minFilter: THREE.LinearMipmapLinearFilter,
            // });

            // this.cubeCamera = new THREE.CubeCamera(0.1, 500, this.cubeRenderTarget);
            // this.cubeCamera.position.copy(new THREE.Vector3(0, 0, 0)); // следует за машиной

            evo6.init(this.models['evo_6'], this.textures.cube);
            // evo6.init(this.models['evo_6'], this.cubeRenderTarget.texture);

            this.playerController = new PlayerController(
                evo6,
                this.scene,
                this.renderer,
                this.camera,
                this.physics,
                this.textures.cube,
                // this.cubeRenderTarget.texture,
            );

            document.getElementById('canvas').appendChild(this.renderer.getElement());

            this.debugController.init(this.scene, this.sun);

            this.clock = new THREE.Clock();

            this.bind();
        });
    }

    // private frameCount = 0;

    // private CUBEMAP_UPDATE_INTERVAL = 6;

    public loop(): void {
        // this.frameCount++;

        const delta = this.clock.getDelta();

        this.debugController.update(delta);

        this.playerController.update(delta);

        this.sun.update(this.camera);

        // this.csm.update();

        this.sky.update(this.sun);

        this.clouds.update(delta);

        // if (this.frameCount % this.CUBEMAP_UPDATE_INTERVAL === 0) { 
        //     this.cubeCamera.position.copy(this.playerController.getPosition());
        //     this.cubeCamera.update(this.renderer.getRender(), this.scene.getScene());
        // }

        this.renderer.render();

        requestAnimationFrame(() => {
            this.loop();
        });
    }
}
