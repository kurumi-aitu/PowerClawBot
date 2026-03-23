import { Logger } from "@/common/impls/Logger";
import { ILogger } from "@/common/interfaces/ILogger";
import {  loggerId } from "@/common/interfaces/serviceId";

import { standaloneService, SyncDescriptor } from "@dfjs/auto-ioc";
import { IAI } from "../../common/src/interfaces/IAI";
import { KimiAI } from "./impls/ais/kimi";
import { IMessageChannel } from "../../common/src/interfaces/IMessageChannel";
import { ConsoleMessageChannel } from "./impls/channels/ConsoleMessageChannel";
import { aiId, channelId } from "./serviceId";


standaloneService.register<ILogger>(loggerId, new SyncDescriptor(Logger, [], true));
standaloneService.register<IAI>(aiId, new SyncDescriptor(KimiAI, [], true));
standaloneService.register<IMessageChannel>(channelId, new SyncDescriptor(ConsoleMessageChannel, [], true));






