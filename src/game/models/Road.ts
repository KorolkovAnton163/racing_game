import * as THREE from "three";
import { IGameObject } from "../interfaces/IGameObject";
import { IModel } from "../interfaces/IModel";
import { Scene } from "../Scene";
import { AmmoPhysics } from "../physics/AmmoPhysics";

export default class Road implements IGameObject {
    public mesh: THREE.Object3D;

    constructor(private readonly scene: Scene, private readonly physics: AmmoPhysics, private readonly model: IModel,) {
        this.mesh = model.body.scene;

        this.mesh.position.set(100, 0, 150);
        this.mesh.rotation.set(0, 90, 0);
        this.mesh.updateMatrixWorld(true);

        this.scene.addObject(this.mesh);

        const { positions, indices } = this.collectRoadMeshData(this.mesh);

        const data = {
            positions,
            indices,
            friction: 1,
        };

        this.physics.addGeometry(this, data);
    }

    private collectRoadMeshData(object: THREE.Object3D): { positions: Float32Array; indices: Uint32Array } {
        const positions: number[] = [];
        const indices: number[] = [];
        let vertexOffset = 0;

        object.traverse((child) => {
            if (!(child instanceof THREE.Mesh)) {
                return;
            }

            const geometry = child.geometry as THREE.BufferGeometry;
            const clonedGeometry = geometry.index ? geometry.toNonIndexed() : geometry.clone();
            clonedGeometry.applyMatrix4(child.matrixWorld);

            const positionAttribute = clonedGeometry.attributes.position;
            const vertexCount = positionAttribute.count;

            for (let i = 0; i < vertexCount; i++) {
                positions.push(
                    positionAttribute.getX(i),
                    positionAttribute.getY(i),
                    positionAttribute.getZ(i)
                );
            }

            for (let i = 0; i < vertexCount; i += 3) {
                indices.push(vertexOffset + i, vertexOffset + i + 1, vertexOffset + i + 2);
            }

            vertexOffset += vertexCount;
        });

        return {
            positions: new Float32Array(positions),
            indices: new Uint32Array(indices),
        };
    }

    uuid(): string {
        return this.mesh.uuid;
    }
    
    update(updates: Float32Array): void {
        //
    }
}