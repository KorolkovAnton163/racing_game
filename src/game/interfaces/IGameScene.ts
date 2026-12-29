export default interface IGameScene {
    init(): Promise<void>;
    update(): void;
    destroy(): void;
}