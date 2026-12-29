import { Camera } from "../Camera";
import { Renderer } from "../Renderer";
import { Scene } from "../Scene";

export default class Scenario {
    public scene: Scene;

    public camera: Camera;

    public renderer: Renderer;

    constructor() {
        this.scene = new Scene();
        this.camera = new Camera();
        this.renderer = new Renderer();
    }

    public loop(): void {
        //
    }
}