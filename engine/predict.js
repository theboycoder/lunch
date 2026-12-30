// Generated from predict.rv32a - FlybyApp interface v0.1.0
// Generated from predict.rv32a - FlybyTick interface v0.1.0
// Generated from predict.rv32a - Predict interface v0.1.0
// DO NOT EDIT. Re-run codegen to update.

import * as __gh_protocol from '@thruputchain/protocol';
import * as __gh_protocol_utils from '@thruputchain/protocol/utils';
import * as __gh_contract_spec from '@thruputchain/contract-spec';
import * as __gh_client_contract from '@thruputchain/client/contract';

const __gh_s = __gh_contract_spec.contractSpecString;

const __gh_entrypoints = {
    FlybyApp: {
        v0_1: {
            flybyReceive: __gh_protocol.contractEntrypointID(__gh_protocol_utils.fromHex('cfeea54a3b0857b7')),
            flybyRelease: __gh_protocol.contractEntrypointID(__gh_protocol_utils.fromHex('309a240177029fe7'))
        }
    },
    FlybyTick: {
        v0_1: {
            flybyTick: __gh_protocol.contractEntrypointID(__gh_protocol_utils.fromHex('ae15cfbfbd8e4d8b'))
        }
    },
    Predict: {
        v0_1: {
            bank: __gh_protocol.contractEntrypointID(__gh_protocol_utils.fromHex('6c326b5fc51d002b')),
            bet: __gh_protocol.contractEntrypointID(__gh_protocol_utils.fromHex('227a419d0f9b6d4a')),
            fund: __gh_protocol.contractEntrypointID(__gh_protocol_utils.fromHex('441b81d203060f4f')),
            initialize: __gh_protocol.contractEntrypointID(__gh_protocol_utils.fromHex('6d4f406264986170')),
            look: __gh_protocol.contractEntrypointID(__gh_protocol_utils.fromHex('e94c54bf4890cc0a')),
            owed: __gh_protocol.contractEntrypointID(__gh_protocol_utils.fromHex('fdcc3408db0ec38c')),
            settle: __gh_protocol.contractEntrypointID(__gh_protocol_utils.fromHex('89071cc16a681e5f'))
        }
    }
};

export const spec = {
    interfaces: [
        {
            name: __gh_s('FlybyApp'),
            vers: __gh_s('0.1.0'),
            throws: [],
            methods: [
                {
                    name: __gh_s('flyby_receive'),
                    args: [
                        { name: __gh_s('delegation'), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } },
                        {
                            name: __gh_s('app'),
                            ty: {
                                v: __gh_contract_spec.ContractTypeKind.Named,
                                named: {
                                    name: {
                                        crate_name: __gh_s('flyby-engine'),
                                        major: __gh_s('0.1'),
                                        module_path: __gh_s('flyby_engine'),
                                        declared: __gh_s('StellarAddress')
                                    },
                                    args: []
                                }
                            }
                        },
                        {
                            name: __gh_s('key'),
                            ty: {
                                v: __gh_contract_spec.ContractTypeKind.Vector,
                                vector: { element: { v: __gh_contract_spec.ContractTypeKind.U8 }, max_len: 128n }
                            }
                        },
                        {
                            name: __gh_s('state'),
                            ty: {
                                v: __gh_contract_spec.ContractTypeKind.Vector,
                                vector: { element: { v: __gh_contract_spec.ContractTypeKind.U8 }, max_len: 4096n }
                            }
                        },
                        {
                            name: __gh_s('data'),
                            ty: {
                                v: __gh_contract_spec.ContractTypeKind.Vector,
                                vector: { element: { v: __gh_contract_spec.ContractTypeKind.U8 }, max_len: 768n }
                            }
                        }
                    ],
                    return_type: { v: __gh_contract_spec.ContractTypeKind.Void },
                    effect: __gh_client_contract.ContractMethodEffect.EffectStateChanging
                },
                {
                    name: __gh_s('flyby_release'),
                    args: [{ name: __gh_s('delegation'), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } }],
                    return_type: { v: __gh_contract_spec.ContractTypeKind.Void },
                    effect: __gh_client_contract.ContractMethodEffect.EffectStateChanging
                }
            ]
        },
        {
            name: __gh_s('FlybyTick'),
            vers: __gh_s('0.1.0'),
            throws: [],
            methods: [
                {
                    name: __gh_s('flyby_tick'),
                    args: [{ name: __gh_s('tag'), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } }],
                    return_type: { v: __gh_contract_spec.ContractTypeKind.Bool },
                    effect: __gh_client_contract.ContractMethodEffect.EffectStateChanging
                }
            ]
        },
        {
            name: __gh_s('Predict'),
            vers: __gh_s('0.1.0'),
            throws: [
                {
                    selector: 0x8811a93af32e118bn,
                    ty: {
                        v: __gh_contract_spec.ContractTypeKind.Named,
                        named: {
                            name: {
                                crate_name: __gh_s('predict'),
                                major: __gh_s('0.1'),
                                module_path: __gh_s('predict'),
                                declared: __gh_s('PredictError')
                            },
                            args: []
                        }
                    }
                }
            ],
            methods: [
                {
                    name: __gh_s('bank'),
                    args: [],
                    return_type: { v: __gh_contract_spec.ContractTypeKind.I128 },
                    effect: null
                },
                {
                    name: __gh_s('bet'),
                    args: [
                        { name: __gh_s('up'), ty: { v: __gh_contract_spec.ContractTypeKind.Bool } },
                        { name: __gh_s('amount'), ty: { v: __gh_contract_spec.ContractTypeKind.I128 } }
                    ],
                    return_type: {
                        v: __gh_contract_spec.ContractTypeKind.Named,
                        named: {
                            name: {
                                crate_name: __gh_s('predict'),
                                major: __gh_s('0.1'),
                                module_path: __gh_s('predict'),
                                declared: __gh_s('Bet')
                            },
                            args: []
                        }
                    },
                    effect: null
                },
                {
                    name: __gh_s('fund'),
                    args: [{ name: __gh_s('amount'), ty: { v: __gh_contract_spec.ContractTypeKind.I128 } }],
                    return_type: { v: __gh_contract_spec.ContractTypeKind.Void },
                    effect: null
                },
                {
                    name: __gh_s('initialize'),
                    args: [
                        {
                            name: __gh_s('config'),
                            ty: {
                                v: __gh_contract_spec.ContractTypeKind.Named,
                                named: {
                                    name: {
                                        crate_name: __gh_s('predict'),
                                        major: __gh_s('0.1'),
                                        module_path: __gh_s('predict'),
                                        declared: __gh_s('Config')
                                    },
                                    args: []
                                }
                            }
                        }
                    ],
                    return_type: { v: __gh_contract_spec.ContractTypeKind.Void },
                    effect: null
                },
                {
                    name: __gh_s('look'),
                    args: [
                        { name: __gh_s('player'), ty: { v: __gh_contract_spec.ContractTypeKind.Address } },
                        { name: __gh_s('after'), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } }
                    ],
                    return_type: {
                        v: __gh_contract_spec.ContractTypeKind.Named,
                        named: {
                            name: {
                                crate_name: __gh_s('predict'),
                                major: __gh_s('0.1'),
                                module_path: __gh_s('predict'),
                                declared: __gh_s('Look')
                            },
                            args: []
                        }
                    },
                    effect: null
                },
                {
                    name: __gh_s('owed'),
                    args: [],
                    return_type: { v: __gh_contract_spec.ContractTypeKind.I128 },
                    effect: null
                },
                {
                    name: __gh_s('settle'),
                    args: [{ name: __gh_s('id'), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } }],
                    return_type: { v: __gh_contract_spec.ContractTypeKind.Void },
                    effect: null
                }
            ]
        }
    ],
    type_defs: [
        {
            v: __gh_contract_spec.ContractTypeDefKind.TypeDefUnion,
            union_def: {
                name: {
                    crate_name: __gh_s('flyby-engine'),
                    major: __gh_s('0.1'),
                    module_path: __gh_s('flyby_engine'),
                    declared: __gh_s('StellarAddress')
                },
                type_params: [],
                cases: [
                    {
                        name: __gh_s('Account'),
                        discriminant: 0n,
                        case_type: {
                            v: __gh_contract_spec.ContractUnionCaseKind.UnionCaseTuple,
                            tuple: [
                                {
                                    v: __gh_contract_spec.ContractTypeKind.Array,
                                    array: { element: { v: __gh_contract_spec.ContractTypeKind.U8 }, len: 32n }
                                }
                            ]
                        }
                    },
                    {
                        name: __gh_s('Contract'),
                        discriminant: 1n,
                        case_type: {
                            v: __gh_contract_spec.ContractUnionCaseKind.UnionCaseTuple,
                            tuple: [
                                {
                                    v: __gh_contract_spec.ContractTypeKind.Array,
                                    array: { element: { v: __gh_contract_spec.ContractTypeKind.U8 }, len: 32n }
                                }
                            ]
                        }
                    }
                ]
            }
        },
        {
            v: __gh_contract_spec.ContractTypeDefKind.TypeDefStruct,
            struct_def: {
                name: {
                    crate_name: __gh_s('predict'),
                    major: __gh_s('0.1'),
                    module_path: __gh_s('predict'),
                    declared: __gh_s('Bet')
                },
                type_params: [],
                fields: [
                    { name: __gh_s('id'), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } },
                    { name: __gh_s('player'), ty: { v: __gh_contract_spec.ContractTypeKind.Address } },
                    { name: __gh_s('up'), ty: { v: __gh_contract_spec.ContractTypeKind.Bool } },
                    { name: __gh_s('stake'), ty: { v: __gh_contract_spec.ContractTypeKind.I128 } },
                    { name: __gh_s('start'), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } },
                    { name: __gh_s('since'), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } },
                    { name: __gh_s('ends'), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } }
                ]
            }
        },
        {
            v: __gh_contract_spec.ContractTypeDefKind.TypeDefStruct,
            struct_def: {
                name: {
                    crate_name: __gh_s('predict'),
                    major: __gh_s('0.1'),
                    module_path: __gh_s('predict'),
                    declared: __gh_s('Config')
                },
                type_params: [],
                fields: [
                    { name: __gh_s('port'), ty: { v: __gh_contract_spec.ContractTypeKind.Address } },
                    {
                        name: __gh_s('home'),
                        ty: {
                            v: __gh_contract_spec.ContractTypeKind.Named,
                            named: {
                                name: {
                                    crate_name: __gh_s('flyby-engine'),
                                    major: __gh_s('0.1'),
                                    module_path: __gh_s('flyby_engine'),
                                    declared: __gh_s('StellarAddress')
                                },
                                args: []
                            }
                        }
                    },
                    { name: __gh_s('tasks'), ty: { v: __gh_contract_spec.ContractTypeKind.Address } },
                    { name: __gh_s('token'), ty: { v: __gh_contract_spec.ContractTypeKind.Address } },
                    { name: __gh_s('feed'), ty: { v: __gh_contract_spec.ContractTypeKind.Address } }
                ]
            }
        },
        {
            v: __gh_contract_spec.ContractTypeDefKind.TypeDefStruct,
            struct_def: {
                name: {
                    crate_name: __gh_s('predict'),
                    major: __gh_s('0.1'),
                    module_path: __gh_s('predict'),
                    declared: __gh_s('Look')
                },
                type_params: [],
                fields: [
                    { name: __gh_s('is_open'), ty: { v: __gh_contract_spec.ContractTypeKind.Bool } },
                    { name: __gh_s('most_up'), ty: { v: __gh_contract_spec.ContractTypeKind.I128 } },
                    { name: __gh_s('most_down'), ty: { v: __gh_contract_spec.ContractTypeKind.I128 } },
                    {
                        name: __gh_s('bets'),
                        ty: {
                            v: __gh_contract_spec.ContractTypeKind.Vector,
                            vector: {
                                element: {
                                    v: __gh_contract_spec.ContractTypeKind.Named,
                                    named: {
                                        name: {
                                            crate_name: __gh_s('predict'),
                                            major: __gh_s('0.1'),
                                            module_path: __gh_s('predict'),
                                            declared: __gh_s('Bet')
                                        },
                                        args: []
                                    }
                                },
                                max_len: 4294967295n
                            }
                        }
                    }
                ]
            }
        },
        {
            v: __gh_contract_spec.ContractTypeDefKind.TypeDefEnum,
            enum_def: {
                name: {
                    crate_name: __gh_s('predict'),
                    major: __gh_s('0.1'),
                    module_path: __gh_s('predict'),
                    declared: __gh_s('PredictError')
                },
                variants: [
                    { name: __gh_s('AlreadyInitialized'), value: 1n },
                    { name: __gh_s('NotAllowed'), value: 2n },
                    { name: __gh_s('Stranger'), value: 3n },
                    { name: __gh_s('NotHere'), value: 4n },
                    { name: __gh_s('NoPrice'), value: 5n },
                    { name: __gh_s('TooSmall'), value: 6n },
                    { name: __gh_s('TooLarge'), value: 7n },
                    { name: __gh_s('SideFull'), value: 8n },
                    { name: __gh_s('TooMany'), value: 9n },
                    { name: __gh_s('NotOver'), value: 10n },
                    { name: __gh_s('NoBet'), value: 11n }
                ]
            }
        }
    ],
    events: [
        {
            name: {
                crate_name: __gh_s('predict'),
                major: __gh_s('0.1'),
                module_path: __gh_s('predict'),
                declared: __gh_s('BetEvent')
            },
            signature: __gh_protocol.topic(
                __gh_protocol_utils.fromHex('a3a9b59947f88a4b5e7b7681abb4a1322742483054a21881875d1f619cf5ef78')
            ),
            topics: [{ name: __gh_s('player'), ty: { v: __gh_contract_spec.ContractTypeKind.Address } }],
            fields: [
                {
                    name: __gh_s('bet'),
                    ty: {
                        v: __gh_contract_spec.ContractTypeKind.Named,
                        named: {
                            name: {
                                crate_name: __gh_s('predict'),
                                major: __gh_s('0.1'),
                                module_path: __gh_s('predict'),
                                declared: __gh_s('Bet')
                            },
                            args: []
                        }
                    }
                }
            ]
        },
        {
            name: {
                crate_name: __gh_s('predict'),
                major: __gh_s('0.1'),
                module_path: __gh_s('predict'),
                declared: __gh_s('SettleEvent')
            },
            signature: __gh_protocol.topic(
                __gh_protocol_utils.fromHex('dcf9b79cac6a0c22e4519cf75336c5510418b4815908f2d35f12241511cb8a68')
            ),
            topics: [{ name: __gh_s('player'), ty: { v: __gh_contract_spec.ContractTypeKind.Address } }],
            fields: [
                {
                    name: __gh_s('bet'),
                    ty: {
                        v: __gh_contract_spec.ContractTypeKind.Named,
                        named: {
                            name: {
                                crate_name: __gh_s('predict'),
                                major: __gh_s('0.1'),
                                module_path: __gh_s('predict'),
                                declared: __gh_s('Bet')
                            },
                            args: []
                        }
                    }
                },
                { name: __gh_s('end'), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } },
                { name: __gh_s('paid'), ty: { v: __gh_contract_spec.ContractTypeKind.I128 } }
            ]
        }
    ]
};

const __gh_codecs = __gh_client_contract.createContractCodecContext(spec.type_defs);

export const FlybyApp = {
    v0_1: {
        /** Declared effect: stateChanging. Author declaration; not compiler/runtime enforced. */
        flybyReceive: __gh_client_contract.defineContractMethod({
            interfaceName: 'FlybyApp',
            interfaceVersion: '0.1.0',
            abiName: 'flyby_receive',
            publicName: 'flybyReceive',
            entrypoint: __gh_entrypoints.FlybyApp.v0_1.flybyReceive,
            effect: spec.interfaces[0].methods[0].effect,
            args: [
                {
                    abiName: 'delegation',
                    publicName: 'delegation',
                    type: spec.interfaces[0].methods[0].args[0].ty
                },
                {
                    abiName: 'app',
                    publicName: 'app',
                    type: spec.interfaces[0].methods[0].args[1].ty
                },
                {
                    abiName: 'key',
                    publicName: 'key',
                    type: spec.interfaces[0].methods[0].args[2].ty
                },
                {
                    abiName: 'state',
                    publicName: 'state',
                    type: spec.interfaces[0].methods[0].args[3].ty
                },
                {
                    abiName: 'data',
                    publicName: 'data',
                    type: spec.interfaces[0].methods[0].args[4].ty
                }
            ],
            returnType: spec.interfaces[0].methods[0].return_type,
            throws: [],
            codecs: __gh_codecs
        }),
        /** Declared effect: stateChanging. Author declaration; not compiler/runtime enforced. */
        flybyRelease: __gh_client_contract.defineContractMethod({
            interfaceName: 'FlybyApp',
            interfaceVersion: '0.1.0',
            abiName: 'flyby_release',
            publicName: 'flybyRelease',
            entrypoint: __gh_entrypoints.FlybyApp.v0_1.flybyRelease,
            effect: spec.interfaces[0].methods[1].effect,
            args: [
                {
                    abiName: 'delegation',
                    publicName: 'delegation',
                    type: spec.interfaces[0].methods[1].args[0].ty
                }
            ],
            returnType: spec.interfaces[0].methods[1].return_type,
            throws: [],
            codecs: __gh_codecs
        })
    }
};

export const FlybyTick = {
    v0_1: {
        /** Declared effect: stateChanging. Author declaration; not compiler/runtime enforced. */
        flybyTick: __gh_client_contract.defineContractMethod({
            interfaceName: 'FlybyTick',
            interfaceVersion: '0.1.0',
            abiName: 'flyby_tick',
            publicName: 'flybyTick',
            entrypoint: __gh_entrypoints.FlybyTick.v0_1.flybyTick,
            effect: spec.interfaces[1].methods[0].effect,
            args: [
                {
                    abiName: 'tag',
                    publicName: 'tag',
                    type: spec.interfaces[1].methods[0].args[0].ty
                }
            ],
            returnType: spec.interfaces[1].methods[0].return_type,
            throws: [],
            codecs: __gh_codecs
        })
    }
};

export const Predict = {
    v0_1: {
        bank: __gh_client_contract.defineContractMethod({
            interfaceName: 'Predict',
            interfaceVersion: '0.1.0',
            abiName: 'bank',
            publicName: 'bank',
            entrypoint: __gh_entrypoints.Predict.v0_1.bank,
            effect: spec.interfaces[2].methods[0].effect,
            args: [],
            returnType: spec.interfaces[2].methods[0].return_type,
            throws: [
                {
                    selector: 0x8811a93af32e118bn,
                    name: 'PredictError',
                    type: spec.interfaces[2].throws[0].ty
                }
            ],
            codecs: __gh_codecs
        }),
        bet: __gh_client_contract.defineContractMethod({
            interfaceName: 'Predict',
            interfaceVersion: '0.1.0',
            abiName: 'bet',
            publicName: 'bet',
            entrypoint: __gh_entrypoints.Predict.v0_1.bet,
            effect: spec.interfaces[2].methods[1].effect,
            args: [
                {
                    abiName: 'up',
                    publicName: 'up',
                    type: spec.interfaces[2].methods[1].args[0].ty
                },
                {
                    abiName: 'amount',
                    publicName: 'amount',
                    type: spec.interfaces[2].methods[1].args[1].ty
                }
            ],
            returnType: spec.interfaces[2].methods[1].return_type,
            throws: [
                {
                    selector: 0x8811a93af32e118bn,
                    name: 'PredictError',
                    type: spec.interfaces[2].throws[0].ty
                }
            ],
            codecs: __gh_codecs
        }),
        fund: __gh_client_contract.defineContractMethod({
            interfaceName: 'Predict',
            interfaceVersion: '0.1.0',
            abiName: 'fund',
            publicName: 'fund',
            entrypoint: __gh_entrypoints.Predict.v0_1.fund,
            effect: spec.interfaces[2].methods[2].effect,
            args: [
                {
                    abiName: 'amount',
                    publicName: 'amount',
                    type: spec.interfaces[2].methods[2].args[0].ty
                }
            ],
            returnType: spec.interfaces[2].methods[2].return_type,
            throws: [
                {
                    selector: 0x8811a93af32e118bn,
                    name: 'PredictError',
                    type: spec.interfaces[2].throws[0].ty
                }
            ],
            codecs: __gh_codecs
        }),
        initialize: __gh_client_contract.defineContractMethod({
            interfaceName: 'Predict',
            interfaceVersion: '0.1.0',
            abiName: 'initialize',
            publicName: 'initialize',
            entrypoint: __gh_entrypoints.Predict.v0_1.initialize,
            effect: spec.interfaces[2].methods[3].effect,
            args: [
                {
                    abiName: 'config',
                    publicName: 'config',
                    type: spec.interfaces[2].methods[3].args[0].ty
                }
            ],
            returnType: spec.interfaces[2].methods[3].return_type,
            throws: [
                {
                    selector: 0x8811a93af32e118bn,
                    name: 'PredictError',
                    type: spec.interfaces[2].throws[0].ty
                }
            ],
            codecs: __gh_codecs
        }),
        look: __gh_client_contract.defineContractMethod({
            interfaceName: 'Predict',
            interfaceVersion: '0.1.0',
            abiName: 'look',
            publicName: 'look',
            entrypoint: __gh_entrypoints.Predict.v0_1.look,
            effect: spec.interfaces[2].methods[4].effect,
            args: [
                {
                    abiName: 'player',
                    publicName: 'player',
                    type: spec.interfaces[2].methods[4].args[0].ty
                },
                {
                    abiName: 'after',
                    publicName: 'after',
                    type: spec.interfaces[2].methods[4].args[1].ty
                }
            ],
            returnType: spec.interfaces[2].methods[4].return_type,
            throws: [
                {
                    selector: 0x8811a93af32e118bn,
                    name: 'PredictError',
                    type: spec.interfaces[2].throws[0].ty
                }
            ],
            codecs: __gh_codecs
        }),
        owed: __gh_client_contract.defineContractMethod({
            interfaceName: 'Predict',
            interfaceVersion: '0.1.0',
            abiName: 'owed',
            publicName: 'owed',
            entrypoint: __gh_entrypoints.Predict.v0_1.owed,
            effect: spec.interfaces[2].methods[5].effect,
            args: [],
            returnType: spec.interfaces[2].methods[5].return_type,
            throws: [
                {
                    selector: 0x8811a93af32e118bn,
                    name: 'PredictError',
                    type: spec.interfaces[2].throws[0].ty
                }
            ],
            codecs: __gh_codecs
        }),
        settle: __gh_client_contract.defineContractMethod({
            interfaceName: 'Predict',
            interfaceVersion: '0.1.0',
            abiName: 'settle',
            publicName: 'settle',
            entrypoint: __gh_entrypoints.Predict.v0_1.settle,
            effect: spec.interfaces[2].methods[6].effect,
            args: [
                {
                    abiName: 'id',
                    publicName: 'id',
                    type: spec.interfaces[2].methods[6].args[0].ty
                }
            ],
            returnType: spec.interfaces[2].methods[6].return_type,
            throws: [
                {
                    selector: 0x8811a93af32e118bn,
                    name: 'PredictError',
                    type: spec.interfaces[2].throws[0].ty
                }
            ],
            codecs: __gh_codecs
        })
    }
};

export const predict = {
    v0_1: {
        BetEvent: __gh_client_contract.defineContractEvent({
            name: 'BetEvent',
            signature: spec.events[0].signature,
            topics: [
                {
                    name: 'player',
                    type: spec.events[0].topics[0].ty,
                    representation: 'address'
                }
            ],
            fields: [{ name: 'bet', type: spec.events[0].fields[0].ty }],
            codecs: __gh_codecs
        }),
        PredictError: {
            AlreadyInitialized: 1n,
            NotAllowed: 2n,
            Stranger: 3n,
            NotHere: 4n,
            NoPrice: 5n,
            TooSmall: 6n,
            TooLarge: 7n,
            SideFull: 8n,
            TooMany: 9n,
            NotOver: 10n,
            NoBet: 11n
        },
        SettleEvent: __gh_client_contract.defineContractEvent({
            name: 'SettleEvent',
            signature: spec.events[1].signature,
            topics: [
                {
                    name: 'player',
                    type: spec.events[1].topics[0].ty,
                    representation: 'address'
                }
            ],
            fields: [
                { name: 'bet', type: spec.events[1].fields[0].ty },
                { name: 'end', type: spec.events[1].fields[1].ty },
                { name: 'paid', type: spec.events[1].fields[2].ty }
            ],
            codecs: __gh_codecs
        })
    }
};

export function decodeEvent(__gh_event) {
    return predict.v0_1.BetEvent.decode(__gh_event) ?? predict.v0_1.SettleEvent.decode(__gh_event);
}

// The types the namespaces above refer to, under names no declaration can capture.
